package com.company.module.kip.service.support;

import org.springframework.stereotype.Component;

import java.util.function.Supplier;

/**
 * 변경 요청 저장·삭제·확정을 한 번에 하나씩 처리하게 하는 잠금.
 * 판 번호 확인과 저장 사이에 다른 사람의 저장이 끼어들지 않게 한다(트랜잭션 커밋까지 잠금 안에서 끝난다).
 * 플랫폼 app 이 한 대로 도는 것을 전제로 한다. 여러 대로 늘리면 DB 잠금으로 바꿔야 한다.
 */
@Component
public class KipWriteGuard {

    private final Object lock = new Object();

    public <T> T run(Supplier<T> work) {
        synchronized (lock) {
            return work.get();
        }
    }
}
