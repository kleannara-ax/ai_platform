package com.company.module.security_log.service;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * 생성형 AI 서비스 판정 (DLP 유출 로그 → 보고서 '생성형 AI 사용현황 / 업로드 파일 내역')
 * <ol>
 *   <li>상세 내용이 'URL:' 로 시작(앞 공백 무시)하고, 바로 뒤 주소의 도메인이 아래 목록에 있으면 그 서비스</li>
 *   <li>그 밖(내용·서브 채널·원본 'AI' 열, 상세 내용 중간의 주소)은 생성형 AI 로 보지 않음</li>
 * </ol>
 * - 목록: 대화형·검색형·코딩·문서/발표·이미지·영상·음성·번역·회의록·요약 등 주요 생성형 AI (국내 서비스 포함)
 * - 도메인은 하위 도메인까지 일치 (예: chat.openai.com → openai.com 규칙)
 */
public final class GenAiCatalog {

    private GenAiCatalog() {
    }

    /** 도메인(접미사) → 서비스 이름. 긴(구체적인) 도메인을 먼저 검사 */
    private static final Map<String, String> DOMAINS = new LinkedHashMap<>();
    private static final Pattern HOST = Pattern.compile(
            "(?i)(?:https?://)?((?:[a-z0-9-]+\\.)+[a-z]{2,})(?=[/:?#\\s'\"\\)]|$)");

    private static void add(String name, String... domains) {
        for (String d : domains) {
            DOMAINS.put(d.toLowerCase(Locale.ROOT), name);
        }
    }

    static {
        // ---- 대화형 · 검색형 (구체적인 하위 도메인 먼저)
        add("Gemini", "gemini.google.com", "bard.google.com", "aistudio.google.com", "notebooklm.google.com", "notebooklm.google");
        add("Microsoft Copilot", "copilot.microsoft.com", "copilot.cloud.microsoft", "m365copilot.com", "sydney.bing.com");
        add("GitHub Copilot", "githubcopilot.com", "copilot-proxy.githubusercontent.com");
        add("Naver CLOVA X", "clova-x.naver.com", "clova.ai", "cue.search.naver.com");
        add("CLOVA Note", "clovanote.naver.com");
        add("Papago", "papago.naver.com", "papago.naver.net");
        add("Meta AI", "meta.ai");
        add("Hugging Face Chat", "huggingface.co");
        add("ChatGPT", "chatgpt.com", "chat.openai.com", "openai.com", "oaiusercontent.com", "sora.com");
        add("Claude", "claude.ai", "anthropic.com");
        add("Perplexity", "perplexity.ai", "pplx.ai");
        add("DeepSeek", "deepseek.com", "deepseek.ai");
        add("Grok", "grok.com", "x.ai");
        add("Mistral Le Chat", "mistral.ai");
        add("뤼튼(wrtn)", "wrtn.ai", "wrtn.io");
        add("AskUp", "askup.upstage.ai", "upstage.ai");
        add("Liner", "liner.com", "getliner.com");
        add("Genspark", "genspark.ai");
        add("Manus", "manus.im");
        add("Poe", "poe.com");
        add("You.com", "you.com");
        add("Character.AI", "character.ai");
        add("Pi", "pi.ai", "inflection.ai");
        add("Phind", "phind.com");
        add("Felo", "felo.ai");
        add("Kimi", "kimi.ai", "kimi.com", "moonshot.cn");
        add("Qwen", "qwen.ai", "tongyi.aliyun.com", "qianwen.aliyun.com", "chat.qwen.ai");
        add("ChatGLM", "chatglm.cn", "zhipuai.cn", "z.ai");
        add("Doubao", "doubao.com");
        add("ERNIE Bot", "yiyan.baidu.com");
        add("Blackbox AI", "blackbox.ai");
        add("Cursor", "cursor.com", "cursor.sh");
        add("Replit AI", "replit.com");
        add("v0", "v0.dev", "v0.app");
        add("Lovable", "lovable.dev");
        add("Bolt", "bolt.new");
        add("Tabnine", "tabnine.com");
        add("Codeium", "codeium.com", "windsurf.com");
        // ---- 문서 · 발표 · 글쓰기 · 요약
        add("Gamma", "gamma.app");
        add("Tome", "tome.app");
        add("Napkin AI", "napkin.ai");
        // app.notion.com = Notion 웹 화면 주소. 로그로는 AI 사용·일반 사용 구분 불가 → 담당자 결정으로 모두 Notion AI 로 셈
        add("Notion AI", "notion.ai", "app.notion.com");
        add("ChatPDF", "chatpdf.com");
        add("Humata", "humata.ai");
        add("SciSpace", "typeset.io", "scispace.com");
        add("Consensus", "consensus.app");
        add("Elicit", "elicit.com", "elicit.org");
        add("QuillBot", "quillbot.com");
        add("Grammarly", "grammarly.com");
        add("Jasper", "jasper.ai");
        add("Copy.ai", "copy.ai");
        add("Writesonic", "writesonic.com");
        add("Monica", "monica.im");
        add("Sider", "sider.ai");
        add("Merlin", "getmerlin.in");
        add("Tactiq", "tactiq.io");
        add("Otter.ai", "otter.ai");
        add("Fireflies", "fireflies.ai");
        add("tl;dv", "tldv.io");
        add("다글로", "daglo.ai");
        add("DeepL", "deepl.com");
        // ---- 이미지 · 영상 · 음성
        add("Midjourney", "midjourney.com");
        add("Adobe Firefly", "firefly.adobe.com");
        add("Ideogram", "ideogram.ai");
        add("Leonardo AI", "leonardo.ai");
        add("Stable Diffusion", "stability.ai", "dreamstudio.ai", "clipdrop.co");
        add("Krea", "krea.ai");
        add("Runway", "runwayml.com", "runway.ml");
        add("Pika", "pika.art");
        add("Luma AI", "lumalabs.ai");
        add("Kling AI", "klingai.com");
        add("HeyGen", "heygen.com");
        add("Synthesia", "synthesia.io");
        add("D-ID", "d-id.com");
        add("Suno", "suno.com", "suno.ai");
        add("Udio", "udio.com");
        add("ElevenLabs", "elevenlabs.io");
        add("Typecast", "typecast.ai");
        add("Vrew", "vrew.ai", "vrew.voyagerx.com");
    }

    /** 상세 내용 맨 앞 'URL: 주소' (대소문자·앞뒤 공백 무시) */
    private static final Pattern URL_PREFIX = Pattern.compile("(?i)^\\s*URL\\s*:\\s*(\\S+)");

    /**
     * 생성형 AI 서비스 이름 (아니면 null) — 상세 내용 맨 앞이 'URL: 주소' 이고 그 주소가 목록에 있을 때만
     *
     * @param detail 원본 '상세 내용' 칸
     */
    public static String fromDetail(String detail) {
        if (detail == null) {
            return null;
        }
        Matcher m = URL_PREFIX.matcher(detail);
        return m.find() ? byUrl(m.group(1)) : null;
    }

    /** 글 안의 도메인 → 서비스 이름 */
    static String byUrl(String text) {
        if (text == null || text.isBlank()) {
            return null;
        }
        Matcher m = HOST.matcher(text);
        List<String> hosts = new ArrayList<>();
        while (m.find()) {
            hosts.add(m.group(1).toLowerCase(Locale.ROOT));
        }
        for (String h : hosts) {
            for (Map.Entry<String, String> e : DOMAINS.entrySet()) {
                String d = e.getKey();
                if (h.equals(d) || h.endsWith("." + d)) {
                    return e.getValue();
                }
            }
        }
        return null;
    }

    /** 목록에 있는 서비스 수 (안내용) */
    public static int size() {
        return (int) DOMAINS.values().stream().distinct().count();
    }

}
