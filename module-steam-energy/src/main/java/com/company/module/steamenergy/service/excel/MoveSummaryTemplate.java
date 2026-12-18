package com.company.module.steamenergy.service.excel;

import org.apache.poi.ss.usermodel.Workbook;
import org.apache.poi.ss.usermodel.WorkbookFactory;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.function.UnaryOperator;
import java.util.regex.Pattern;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;
import java.util.zip.ZipOutputStream;

/**
 * 에너지 회계비용 서식을 시트 한 장만 쓰려고 열 때 — 이름 정의 · 외부 파일 링크 · 차트를 걷어 내고 연다.
 *
 * <p>이 서식에는 옛 이름 정의가 9천 개 넘게 있어, 그대로 열면 POI 가 시트 하나를 지우는 데 몇 분이 지나도 끝나지 않는다
 * (지울 때마다 이름 전부를 글자로 바꿔 견준다). 연료비 요약 시트의 수식은 이름도 외부 링크도 쓰지 않는다.
 * 차트는 다른 시트의 것인데, POI 로 시트를 지워도 파일 안에 남아 크기만 키운다.
 */
public final class MoveSummaryTemplate {

    private static final Pattern NAMES_AND_LINKS = Pattern.compile(
            "<definedNames.*?</definedNames>|<externalReferences.*?</externalReferences>", Pattern.DOTALL);
    private static final Pattern LINK_RELATION = Pattern.compile("<Relationship [^>]*externalLink[^>]*/>");
    private static final Pattern CHART_RELATION = Pattern.compile("<Relationship [^>]*/charts/[^>]*/>");
    private static final Pattern DROPPED_CONTENT_TYPE = Pattern.compile("<Override [^>]*(?:/xl/externalLinks/|/xl/charts/)[^>]*/>");

    private MoveSummaryTemplate() {
    }

    public static Workbook open(Path path) throws IOException {
        ByteArrayOutputStream slim = new ByteArrayOutputStream();
        try (InputStream in = Files.newInputStream(path);
             ZipInputStream zip = new ZipInputStream(in);
             ZipOutputStream out = new ZipOutputStream(slim)) {
            for (ZipEntry entry = zip.getNextEntry(); entry != null; entry = zip.getNextEntry()) {
                String name = entry.getName();
                if (name.startsWith("xl/externalLinks/") || name.startsWith("xl/charts/")) continue;
                out.putNextEntry(new ZipEntry(name));
                switch (name) {
                    case "xl/workbook.xml" -> edit(zip, out, xml -> NAMES_AND_LINKS.matcher(xml).replaceAll(""));
                    case "xl/_rels/workbook.xml.rels" -> edit(zip, out, xml -> LINK_RELATION.matcher(xml).replaceAll(""));
                    case "[Content_Types].xml" -> edit(zip, out, xml -> DROPPED_CONTENT_TYPE.matcher(xml).replaceAll(""));
                    default -> {
                        if (name.startsWith("xl/drawings/_rels/")) edit(zip, out, xml -> CHART_RELATION.matcher(xml).replaceAll(""));
                        else zip.transferTo(out);
                    }
                }
                out.closeEntry();
            }
        }
        return WorkbookFactory.create(new ByteArrayInputStream(slim.toByteArray()));
    }

    private static void edit(InputStream in, ZipOutputStream out, UnaryOperator<String> change) throws IOException {
        String xml = new String(in.readAllBytes(), StandardCharsets.UTF_8);
        out.write(change.apply(xml).getBytes(StandardCharsets.UTF_8));
    }
}
