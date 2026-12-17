package ai.enviroforge.core.controller;

import ai.enviroforge.core.config.DynamicDatabaseManager;
import io.jsonwebtoken.Claims;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.*;

import javax.crypto.SecretKey;
import java.nio.charset.StandardCharsets;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.*;

@RestController
@RequestMapping("/api/java")
public class JavaCoreController {

    private final DynamicDatabaseManager dbManager;
    private final String jwtSecret;

    public JavaCoreController(
            DynamicDatabaseManager dbManager,
            @Value("${enviroforge.jwt-secret}") String jwtSecret
    ) {
        this.dbManager = dbManager;
        this.jwtSecret = jwtSecret;
    }

    @GetMapping("/health")
    public ResponseEntity<Map<String, Object>> health() {
        Map<String, Object> body = new LinkedHashMap<>(dbManager.getStatus());
        body.put("timestamp", Instant.now().toString());
        return ResponseEntity.ok(body);
    }

    @GetMapping("/projects")
    public ResponseEntity<?> listProjects(
            @RequestHeader(value = "Authorization", required = false) String authHeader
    ) {
        Claims claims = validateJwt(authHeader);
        if (claims == null) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                    .body(Map.of("error", "unauthorized", "message", "Valid Bearer JWT required"));
        }
        if (!dbManager.isConfigured()) {
            return ResponseEntity.status(HttpStatus.SERVICE_UNAVAILABLE)
                    .body(Map.of("error", "database_unconfigured", "missing_config", List.of("DATABASE_URL")));
        }
        JdbcTemplate jdbc = dbManager.getJdbcTemplate();
        List<Map<String, Object>> rows = jdbc.queryForList(
                "SELECT id, name, slug, description, language, framework, status, created_at FROM projects WHERE deleted_at IS NULL ORDER BY created_at DESC"
        );
        return ResponseEntity.ok(Map.of("items", rows, "source", "java-spring-boot"));
    }

    @GetMapping("/releases")
    public ResponseEntity<?> listReleases(
            @RequestHeader(value = "Authorization", required = false) String authHeader
    ) {
        Claims claims = validateJwt(authHeader);
        if (claims == null) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                    .body(Map.of("error", "unauthorized", "message", "Valid Bearer JWT required"));
        }
        if (!dbManager.isConfigured()) {
            return ResponseEntity.status(HttpStatus.SERVICE_UNAVAILABLE)
                    .body(Map.of("error", "database_unconfigured", "missing_config", List.of("DATABASE_URL")));
        }
        JdbcTemplate jdbc = dbManager.getJdbcTemplate();
        List<Map<String, Object>> rows = jdbc.queryForList(
                "SELECT id, project_id, version, build_status, test_approval_status, deployment_status, target_stage, artifact_ref, created_at FROM releases ORDER BY created_at DESC"
        );
        return ResponseEntity.ok(Map.of("items", rows, "source", "java-spring-boot"));
    }

    @PostMapping("/releases/{releaseId}/verify-policy")
    public ResponseEntity<?> verifyReleasePolicy(
            @PathVariable String releaseId,
            @RequestHeader(value = "Authorization", required = false) String authHeader
    ) {
        Claims claims = validateJwt(authHeader);
        if (claims == null) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                    .body(Map.of("error", "unauthorized", "message", "Valid Bearer JWT required"));
        }
        if (!dbManager.isConfigured()) {
            return ResponseEntity.status(HttpStatus.SERVICE_UNAVAILABLE)
                    .body(Map.of("error", "database_unconfigured"));
        }
        JdbcTemplate jdbc = dbManager.getJdbcTemplate();
        List<Map<String, Object>> rows = jdbc.queryForList(
                "SELECT id, version, build_status, test_approval_status, deployment_status FROM releases WHERE id = ?",
                releaseId
        );
        if (rows.isEmpty()) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND).body(Map.of("error", "release_not_found"));
        }
        Map<String, Object> rel = rows.get(0);
        boolean buildOk = "passed".equals(rel.get("build_status"));
        boolean approved = "approved".equals(rel.get("test_approval_status"));
        boolean eligible = buildOk && approved;

        Map<String, Object> result = new LinkedHashMap<>();
        result.put("release_id", releaseId);
        result.put("version", rel.get("version"));
        result.put("build_passed", buildOk);
        result.put("approval_granted", approved);
        result.put("eligible_for_deployment", eligible);
        result.put("checked_at", Timestamp.from(Instant.now()).toString());
        return ResponseEntity.ok(result);
    }

    private Claims validateJwt(String authHeader) {
        if (authHeader == null || !authHeader.startsWith("Bearer ")) {
            return null;
        }
        String token = authHeader.substring(7).trim();
        try {
            byte[] keyBytes = jwtSecret.getBytes(StandardCharsets.UTF_8);
            if (keyBytes.length < 32) {
                keyBytes = Arrays.copyOf(keyBytes, 32);
            }
            SecretKey key = Keys.hmacShaKeyFor(keyBytes);
            return Jwts.parser().verifyWith(key).build().parseSignedClaims(token).getPayload();
        } catch (Exception e) {
            return null;
        }
    }
}
