package com.company.module.personalinfo.config;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.annotation.Order;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.web.SecurityFilterChain;

/**
 * 개인정보 위수탁 관리 화면 전용 보안 체인.
 *
 * <p>core 를 수정하지 않고, 모듈이 자기 화면 경로에 대한 독립 SecurityFilterChain 을 기여한다.
 * (module-safety 의 {@code /safety/**}, module-kims 의 {@code /kims/**} 체인과 같은 방식, @Order(-2) 로 먼저 매칭)
 *
 * <ul>
 *   <li>{@code /personalinfo/**} — 화면(정적 HTML/JS/CSS). 플랫폼 SPA iframe 으로 로드되는데
 *       iframe 진입 요청에는 Authorization 헤더를 실을 수 없어, 공개하지 않으면 401 로 화면이 뜨지 않는다.
 *       X-Frame-Options 는 sameOrigin. 화면 자체에는 업무 데이터가 없다.</li>
 * </ul>
 *
 * <p>{@code /personalinfo-api/**} 는 여기서 매칭하지 않는다. core 메인 체인의
 * {@code anyRequest().authenticated()} 가 적용되어 플랫폼 JWT 로 보호되고,
 * 각 컨트롤러의 {@code @PreAuthorize} 로 역할까지 확인된다.
 *
 * <p>core 담당자가 core {@code SecurityConfig} 공개 경로 목록에
 * {@code .requestMatchers("/personalinfo/**").permitAll()} 을 추가하면 이 클래스는 지워도 된다.
 */
@Configuration
public class PersonalInfoSecurityConfig {

    @Bean
    @Order(-2)
    public SecurityFilterChain personalInfoPageSecurityFilterChain(HttpSecurity http) throws Exception {
        http
            .securityMatcher("/personalinfo/**")
            .csrf(AbstractHttpConfigurer::disable)
            .headers(headers -> headers.frameOptions(frame -> frame.sameOrigin()))
            .sessionManagement(session -> session.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
            .authorizeHttpRequests(auth -> auth.anyRequest().permitAll());
        return http.build();
    }
}
