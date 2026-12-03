package com.company.module.autodrawing.dto;

import lombok.*;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

/** 자동도면 노트(주기) 요청/응답 DTO */
@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class NoteDto {

    @NotNull
    private Integer lineSeq;
    @Size(max = 500)
    private String lineText;

    public static NoteDto from(com.company.module.autodrawing.entity.AutodrawingNote e) {
        return NoteDto.builder()
                .lineSeq(e.getLineSeq())
                .lineText(e.getLineText())
                .build();
    }
}
