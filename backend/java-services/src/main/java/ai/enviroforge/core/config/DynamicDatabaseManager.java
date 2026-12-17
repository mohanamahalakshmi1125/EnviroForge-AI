package ai.enviroforge.core.config;

import com.zaxxer.hikari.HikariConfig;
import com.zaxxer.hikari.HikariDataSource;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

import javax.sql.DataSource;
import java.net.URI;
import java.sql.Connection;
import java.util.LinkedHashMap;
import java.util.Map;

/**
 * Manages the shared PostgreSQL connection from DATABASE_URL (Neon / Railway / Local)
 * without crashing startup if DATABASE_URL is not yet configured.
 */
@Component
public class DynamicDatabaseManager {

    private final String rawDatabaseUrl;
    private volatile DataSource dataSource;
    private volatile JdbcTemplate jdbcTemplate;
    private volatile String provider = "unconfigured";

    public DynamicDatabaseManager(@Value("${enviroforge.database-url:}") String rawDatabaseUrl) {
        this.rawDatabaseUrl = rawDatabaseUrl == null ? "" : rawDatabaseUrl.trim();
        initialize();
    }

    private void initialize() {
        if (this.rawDatabaseUrl.isEmpty()) {
            this.provider = "unconfigured";
            return;
        }
        try {
            String normalized = this.rawDatabaseUrl
                    .replace("postgresql+psycopg://", "postgresql://")
                    .replace("postgres://", "postgresql://");

            if (normalized.startsWith("jdbc:")) {
                HikariConfig cfg = new HikariConfig();
                cfg.setJdbcUrl(normalized);
                cfg.setMaximumPoolSize(5);
                this.dataSource = new HikariDataSource(cfg);
                this.jdbcTemplate = new JdbcTemplate(this.dataSource);
                this.provider = normalized.contains("h2:") ? "h2_test" : "jdbc";
                return;
            }

            URI uri = URI.create(normalized);
            String host = uri.getHost();
            int port = uri.getPort() > 0 ? uri.getPort() : 5432;
            String path = uri.getPath() != null ? uri.getPath() : "/enviroforge";
            String query = uri.getQuery();
            if (query != null) {
                query = query.replace("channel_binding=", "channelBinding=");
            }
            String jdbcUrl = "jdbc:postgresql://" + host + ":" + port + path + (query != null ? "?" + query : "");

            String userInfo = uri.getUserInfo() != null ? uri.getUserInfo() : "";
            String[] creds = userInfo.split(":", 2);
            String username = creds.length > 0 ? creds[0] : "";
            String password = creds.length > 1 ? creds[1] : "";

            HikariConfig cfg = new HikariConfig();
            cfg.setJdbcUrl(jdbcUrl);
            if (!username.isEmpty()) cfg.setUsername(username);
            if (!password.isEmpty()) cfg.setPassword(password);
            cfg.setMaximumPoolSize(5);
            cfg.setConnectionTimeout(5000);
            cfg.setIdleTimeout(30000);
            cfg.setMaxLifetime(300000);

            this.dataSource = new HikariDataSource(cfg);
            this.jdbcTemplate = new JdbcTemplate(this.dataSource);
            this.provider = detectProvider(host);
        } catch (Exception e) {
            this.provider = "error";
        }
    }

    private String detectProvider(String host) {
        if (host == null) return "postgresql";
        String lower = host.toLowerCase();
        if (lower.contains("neon.tech")) return "neon";
        if (lower.contains("railway.app") || lower.contains("rlwy.net")) return "railway";
        if (lower.contains("supabase")) return "supabase";
        if (lower.equals("localhost") || lower.equals("127.0.0.1")) return "local_postgres";
        return "postgresql";
    }

    public boolean isConfigured() {
        return jdbcTemplate != null;
    }

    public JdbcTemplate getJdbcTemplate() {
        return jdbcTemplate;
    }

    public void setTestDataSource(DataSource ds, String providerName) {
        this.dataSource = ds;
        this.jdbcTemplate = new JdbcTemplate(ds);
        this.provider = providerName;
    }

    public Map<String, Object> getStatus() {
        Map<String, Object> status = new LinkedHashMap<>();
        status.put("service", "enviroforge-java-core");
        status.put("provider", provider);
        if (!isConfigured()) {
            status.put("connected", false);
            status.put("status", "unconfigured");
            status.put("missing_config", new String[]{"DATABASE_URL"});
            return status;
        }
        try (Connection conn = dataSource.getConnection()) {
            boolean valid = conn.isValid(3);
            status.put("connected", valid);
            status.put("status", valid ? "connected" : "error");
        } catch (Exception ex) {
            status.put("connected", false);
            status.put("status", "error");
            status.put("error", ex.getMessage());
        }
        return status;
    }
}
