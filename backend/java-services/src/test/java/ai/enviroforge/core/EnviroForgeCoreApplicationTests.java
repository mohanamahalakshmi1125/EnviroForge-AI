package ai.enviroforge.core;

import ai.enviroforge.core.config.DynamicDatabaseManager;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import org.junit.jupiter.api.MethodOrderer;
import org.junit.jupiter.api.Order;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestMethodOrder;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.test.web.servlet.MockMvc;

import javax.crypto.SecretKey;
import java.nio.charset.StandardCharsets;
import java.util.Date;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@TestMethodOrder(MethodOrderer.OrderAnnotation.class)
class EnviroForgeCoreApplicationTests {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private DynamicDatabaseManager dbManager;

    @Test
    @Order(1)
    void healthReportsUnconfiguredWhenNoDatabaseUrlProvided() throws Exception {
        mockMvc.perform(get("/api/java/health"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.service").value("enviroforge-java-core"))
                .andExpect(jsonPath("$.status").value("unconfigured"));
    }

    @Test
    @Order(2)
    void authenticatedProjectsEndpointQueriesSharedSchema() throws Exception {
        DriverManagerDataSource h2 = new DriverManagerDataSource();
        h2.setDriverClassName("org.h2.Driver");
        h2.setUrl("jdbc:h2:mem:testdb;MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE;DB_CLOSE_DELAY=-1");
        dbManager.setTestDataSource(h2, "h2_test");
        dbManager.getJdbcTemplate().execute(
                "CREATE TABLE IF NOT EXISTS projects (id VARCHAR(36) PRIMARY KEY, name VARCHAR(150), slug VARCHAR(160), description TEXT, language VARCHAR(64), framework VARCHAR(64), status VARCHAR(32), deleted_at TIMESTAMP, created_at TIMESTAMP)"
        );
        dbManager.getJdbcTemplate().execute(
                "INSERT INTO projects (id, name, slug, language, status, created_at) VALUES ('p-1', 'Core API', 'core-api', 'Java', 'active', CURRENT_TIMESTAMP)"
        );

        String secret = "dev-insecure-jwt-secret-change-before-production-64chars";
        SecretKey key = Keys.hmacShaKeyFor(secret.getBytes(StandardCharsets.UTF_8));
        String jwt = Jwts.builder()
                .subject("user-1")
                .claim("role", "Super Admin")
                .issuedAt(new Date())
                .expiration(new Date(System.currentTimeMillis() + 60000))
                .signWith(key)
                .compact();

        mockMvc.perform(get("/api/java/projects").header("Authorization", "Bearer " + jwt))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.source").value("java-spring-boot"))
                .andExpect(jsonPath("$.items[0].name").value("Core API"));
    }
}
