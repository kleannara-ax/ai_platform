package com.company.module.kip.config;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.annotation.Order;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.web.SecurityFilterChain;

/**
 * KIP 화면(정적 HTML/JS) 공개 경로.
 *
 * <p>{@code /kip/**} 는 플랫폼 SPA 가 iframe 으로 불러오는 화면이라 Authorization 헤더를 보낼 수 없다.
 * core 의 {@code anyRequest().authenticated()} 에 걸리면 화면이 401 로 뜨지 않으므로 이 경로만 공개한다.
 * 데이터는 {@code /kip-api/**} 로만 오가며, 그 경로는 여기서 매칭하지 않아 core 메인 체인의 JWT 인증과
 * 각 컨트롤러의 {@code @PreAuthorize} 가 그대로 적용된다.
 *
 * <h2>업무 모듈 표준과의 차이 — core 정리 대기</h2>
 * 표준은 모듈의 SecurityConfig 생성을 금지한다. core 를 고칠 수 없어 module-safety·module-kims 와 같은 방식으로
 * 둔 예외다(2026-12-09 담당자 결정). core {@code SecurityConfig} 의 공개 경로 목록에 아래 한 줄이 들어가면
 * 이 클래스를 지운다.
 * <pre>
 * .requestMatchers("/kip/**").permitAll()   // 화면(iframe 로드)
 * </pre>
 */
@Configuration
public class KipPageSecurityConfig {

    @Bean
    @Order(-2)
    public SecurityFilterChain kipPageSecurityFilterChain(HttpSecurity http) throws Exception {
        http
            .securityMatcher("/kip/**")
            .csrf(AbstractHttpConfigurer::disable)
            .headers(headers -> headers.frameOptions(frame -> frame.sameOrigin()))
            .sessionManagement(session -> session.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
            .authorizeHttpRequests(auth -> auth.anyRequest().permitAll());
        return http.build();
    }
}
