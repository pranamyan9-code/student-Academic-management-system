package com.vanguard.sms.security;

import com.vanguard.sms.entity.AuditLog;
import com.vanguard.sms.repository.AcademicRepositories.AuditLogRepository;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import lombok.RequiredArgsConstructor;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.AuthenticationSuccessHandler;
import java.io.IOException;

@Configuration
@EnableWebSecurity
@EnableMethodSecurity
@RequiredArgsConstructor
public class SecurityConfig {

    private final AuditLogRepository auditLogRepository;

    @Bean
    public PasswordEncoder passwordEncoder() {
        return new BCryptPasswordEncoder(12);
    }

    @Bean
    public AuthenticationSuccessHandler rolePortalSuccessHandler() {
        return (HttpServletRequest request, HttpServletResponse response, Authentication authentication) -> {
            String role = authentication.getAuthorities().stream()
                    .map(GrantedAuthority::getAuthority)
                    .findFirst()
                    .orElse("ROLE_STUDENT")
                    .replace("ROLE_", "");

            String expectedPortal = request.getParameter("portalRole");
            if (expectedPortal != null && !expectedPortal.isBlank() && !expectedPortal.equalsIgnoreCase(role)) {
                request.getSession().invalidate();
                response.sendRedirect("/portal/" + expectedPortal.toLowerCase() + "/login?mismatch=true");
                return;
            }

            AuditLog log = new AuditLog();
            log.setUsername(authentication.getName());
            log.setRole(role);
            log.setAction("LOGIN_SUCCESS");
            log.setDetails("Signed into " + role + " portal");
            auditLogRepository.save(log);

            response.sendRedirect("/dashboard/" + role.toLowerCase());
        };
    }

    @Bean
    public SecurityFilterChain securityFilterChain(HttpSecurity http) throws Exception {
        http
            .authorizeHttpRequests(auth -> auth
                .requestMatchers("/", "/portals", "/portal/*/login", "/css/**", "/js/**", "/images/**", "/error").permitAll()
                .requestMatchers("/dashboard/principal/**", "/api/principal/**").hasRole("PRINCIPAL")
                .requestMatchers("/dashboard/hod/**", "/api/hod/**").hasAnyRole("HOD", "PRINCIPAL", "ADMIN")
                .requestMatchers("/dashboard/faculty/**", "/api/faculty/**").hasAnyRole("FACULTY", "HOD", "ADMIN")
                .requestMatchers("/dashboard/student/**", "/api/student/**").hasRole("STUDENT")
                .requestMatchers("/dashboard/library/**", "/api/library/**").hasAnyRole("LIBRARY", "ADMIN")
                .requestMatchers("/dashboard/accounts/**", "/api/accounts/**").hasAnyRole("ACCOUNTS", "ADMIN")
                .requestMatchers("/dashboard/examination/**", "/api/examination/**").hasAnyRole("EXAMINATION", "ADMIN")
                .requestMatchers("/dashboard/admin/**", "/api/admin/**").hasRole("ADMIN")
                .requestMatchers("/reports/**").authenticated()
                .anyRequest().authenticated()
            )
            .formLogin(form -> form
                .loginPage("/portals")
                .loginProcessingUrl("/perform-login")
                .successHandler(rolePortalSuccessHandler())
                .failureUrl("/portals?error=true")
                .permitAll()
            )
            .logout(logout -> logout
                .logoutUrl("/logout")
                .logoutSuccessUrl("/portals?logout=true")
                .invalidateHttpSession(true)
                .deleteCookies("JSESSIONID")
            )
            .sessionManagement(session -> session
                .sessionFixation().migrateSession()
                .maximumSessions(2)
            );

        return http.build();
    }
}
