package com.nano.clinicbooking.service.chat;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.nano.clinicbooking.service.doctorshift.DoctorShiftService;
import com.nano.clinicbooking.service.gemini.GeminiClient;
import io.grpc.Status;
import io.grpc.StatusRuntimeException;
import io.qdrant.client.QdrantClient;
import io.qdrant.client.QdrantGrpcClient;
import io.qdrant.client.grpc.Collections.Distance;
import io.qdrant.client.grpc.Collections.VectorParams;
import io.qdrant.client.grpc.Points.ScoredPoint;
import io.qdrant.client.grpc.Points.SearchPoints;
import io.qdrant.client.grpc.Points.WithPayloadSelector;
import jakarta.annotation.PostConstruct;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.ExecutionException;
import java.util.stream.Collectors;

@Service
@Slf4j
public class RagChatService {

    private final GeminiClient gemini;
    private final QdrantClient qdrant;
    private final String collection;

    // Gemini Embedding (HTTP)
    private final String geminiApiKey;
    private final String geminiApiBase;
    private final String embeddingModel;
    private final TodayShiftsAnswerer todayShiftsAnswerer;

    private final HttpClient http = HttpClient.newBuilder()
            .version(HttpClient.Version.HTTP_2)
            .connectTimeout(Duration.ofSeconds(15))
            .build();
    private final ObjectMapper mapper = new ObjectMapper();

    public RagChatService(
            GeminiClient geminiClient,
            @Value("${qdrant.host}") String qdrantHost,
            @Value("${qdrant.port:6334}") int qdrantPort,
            @Value("${qdrant.api-key}") String qdrantApiKey,
            @Value("${qdrant.collection:nano_knowledge_base}") String collectionName,
            @Value("${gemini.api.key}") String geminiApiKey,
            @Value("${gemini.api.base:https://generativelanguage.googleapis.com/v1beta}") String geminiApiBase,
            @Value("${gemini.embedding.model:text-embedding-004}") String embeddingModel, DoctorShiftService doctorShiftService, TodayShiftsAnswerer todayShiftsAnswerer
    ) {
        this.gemini = geminiClient;
        this.collection = collectionName;
        this.todayShiftsAnswerer = todayShiftsAnswerer;


        QdrantGrpcClient grpc = QdrantGrpcClient.newBuilder(qdrantHost, qdrantPort, true)
                .withApiKey(qdrantApiKey)
                .build();
        this.qdrant = new QdrantClient(grpc);

        this.geminiApiKey = geminiApiKey;
        this.geminiApiBase = geminiApiBase;
        this.embeddingModel = embeddingModel;
    }

    @PostConstruct
    public void init() throws Exception {
        ensureCollection(768); // đổi 768 nếu model embedding khác kích thước
    }


    private void ensureCollection(int embeddingDim) throws Exception {
        try {
            qdrant.getCollectionInfoAsync(collection).get();
            log.info("Qdrant collection '{}' đã tồn tại.", collection);
        } catch (ExecutionException ex) {
            var cause = ex.getCause();
            if (cause instanceof StatusRuntimeException sre
                    && sre.getStatus().getCode() == Status.Code.NOT_FOUND) {
                log.warn("Chưa có collection '{}', tạo mới…", collection);
                qdrant.createCollectionAsync(
                        collection,
                        VectorParams.newBuilder()
                                .setSize(embeddingDim)
                                .setDistance(Distance.Cosine)
                                .build()
                ).get();
                log.info("Đã tạo collection '{}'.", collection);
            } else {
                throw ex;
            }
        }
    }


    /**
     * RAG: embed -> search -> build context -> gọi Gemini
     */
    public String ask(String question) {
        try {
            // 1️ Nếu user hỏi giới thiệu → trả lời ngay
            if (isIntroIntent(question)) {
                String ai = tryIntroWithAI(question);
                if (ai != null && !ai.isBlank()) return ai.trim();
                return getClinicIntro();
            }

            // 2) Dùng AI phân loại intent “lich/khac”
            String intentPrompt = """
                    Đọc kỹ câu hỏi sau: "%s"
                    Nếu người dùng đang hỏi về lịch khám, ca khám, hoặc lịch hôm nay,
                    chỉ trả về đúng chữ "lich".
                    Ngược lại, trả về "khac".
                    """.formatted((question));
            String intent = gemini.generateHtml(intentPrompt).trim().toLowerCase();

            if (intent.contains("lich")) {
                // Rẽ nhánh sang câu trả lời lịch hôm nay từ DB
                return todayShiftsAnswerer.answer(question);
            }
            // 3 Nếu không, thực hiện RAG search như bình thường
            List<Float> queryVec = embed(question);
            if (queryVec == null || queryVec.isEmpty()) {
                return "Không tạo được embedding cho câu hỏi.";
            }


            SearchPoints search = SearchPoints.newBuilder()
                    .setCollectionName(collection)
                    .addAllVector(queryVec) // v1.15.0: nhận List<Float>
                    .setLimit(5)
                    .setWithPayload(WithPayloadSelector.newBuilder().setEnable(true).build())
                    .build();

            List<ScoredPoint> hits = qdrant.searchAsync(search).get();

            String context = hits.stream()
                    .map(p -> {
                        var v = p.getPayloadMap().get("text");
                        return v != null ? v.getStringValue() : "";
                    })
                    .filter(s -> !s.isBlank())
                    .collect(Collectors.joining("\n---\n"));

            String intro = """
                    Bạn là trợ lý ảo của phòng khám Nano Clinic — một phòng khám đa khoa hiện đại tại Đà Nẵng.
                    Nhiệm vụ của bạn là trò chuyện, hỗ trợ bệnh nhân đặt lịch, tra cứu thông tin bác sĩ,
                    và trả lời các câu hỏi về dịch vụ, quy trình, hoặc giờ làm việc của phòng khám.
                    
                    """;
            String prompt = """
                    Dưới đây là tư liệu liên quan (có thể trống):
                    %s
                    
                    Câu hỏi: %s
                    Yêu cầu: trả lời ngắn gọn, chính xác, tiếng Việt tự nhiên.
                    
                    
                    """.formatted(context, question);


            String answer = gemini.generateHtml(prompt);
            return (answer == null || answer.isBlank())
                    ? "Xin lỗi, hiện chưa thể trả lời câu hỏi này."
                    : answer.trim();

        } catch (Exception e) {
            log.error("ask() error", e);
            return "Đã xảy ra lỗi: " + e.getMessage();
        }
    }

    //  Xác định nếu người dùng đang hỏi giới thiệu phòng khám
    private boolean isIntroIntent(String q) {
        if (q == null) return false;
        String s = q.toLowerCase();
        return s.contains("giới thiệu") ||
                s.contains("phòng khám nano") ||
                s.contains("nano clinic") ||
                s.contains("về nano") ||
                (s.contains("phòng khám") && (s.contains("ở đâu") || s.contains("thông tin")));
    }

    /**
     * Dùng AI sinh lời giới thiệu ngắn gọn; trả null nếu lỗi/rỗng để fallback
     */
    private String tryIntroWithAI(String userQuestion) {
        String prompt = """
                Bạn là trợ lý của **Nano Clinic** (phòng khám đa khoa tại Đà Nẵng).
                Hãy viết một đoạn **giới thiệu 4–6 câu, tiếng Việt tự nhiên**, nêu:
                • Dịch vụ chính (nội tổng quát, nhi, sản, TMH, tim mạch, da liễu, xét nghiệm/siêu âm…)
                • Địa chỉ/hotline:032594011/giờ làm việc Thứ 2 – Chủ nhật, từ 7:30 – 19:00]
                • Văn phong thân thiện, súc tích, không liệt kê quá dài, không phóng đại.
                Câu hỏi người dùng: "%s"
                nếu có ai hỏi về phòng khám, hãy trả lời theo yêu cầu trên.
                Nếu câu hỏi không liên quan đến phòng khám, phòng khám bạn  , trả về bạn đang hoi về gì.
                Ấn định trả về DUY NHẤT đoạn giới thiệu, KHÔNG
                """.formatted(userQuestion);
        try {
            String ans = gemini.generateHtml(prompt);
            return (ans == null || ans.isBlank()) ? null : ans;
        } catch (Exception e) {
            log.error("[INTRO-AI] error", e);
            return null;
        }
    }

    //  //fallback
    private String getClinicIntro() {
        return """
                💙 **Phòng khám Nano Clinic** là phòng khám đa khoa hiện đại tại **Đà Nẵng**,
                cung cấp các dịch vụ y tế chất lượng cao gồm:
                - Khám và điều trị nội tổng quát, nhi khoa, sản khoa, tai mũi họng, tim mạch, da liễu...
                - Xét nghiệm, siêu âm, chẩn đoán hình ảnh.
                - Đặt lịch và quản lý hồ sơ sức khoẻ trực tuyến.
                
                🌿 Nano Clinic hướng tới mô hình **y tế thông minh**, chăm sóc bệnh nhân tận tâm.
                📍 **Địa chỉ:** 123 Nguyễn Văn Linh, Hải Châu, Đà Nẵng  
                ☎️ **Hotline:** 0905 123 456  
                🕐 **Giờ làm việc:** Thứ 2 – Chủ nhật (7h30 – 20h00)
                """;
    }

    /* ===== Gemini Embedding ===== */
    private List<Float> embed(String text) {
        try {
            if (geminiApiKey == null || geminiApiKey.isBlank()) return null;

            String base = geminiApiBase == null ? "" : geminiApiBase.replaceAll("/+$", "");
            String url = String.format("%s/models/%s:embedContent?key=%s", base, embeddingModel, geminiApiKey);

            String body = """
                    {
                      "model": "models/%s",
                      "content": { "parts": [ { "text": %s } ] }
                    }
                    """.formatted(embeddingModel, jsonQuote(text));

            HttpRequest req = HttpRequest.newBuilder()
                    .uri(URI.create(url))
                    .timeout(Duration.ofSeconds(30))
                    .header("Content-Type", "application/json")
                    .POST(HttpRequest.BodyPublishers.ofString(body))
                    .build();

            HttpResponse<String> resp = http.send(req, HttpResponse.BodyHandlers.ofString());
            if (resp.statusCode() != 200) {
                log.warn("Embedding HTTP {}: {}", resp.statusCode(), resp.body());
                return null;
            }

            JsonNode root = mapper.readTree(resp.body());
            JsonNode values = root.path("embedding").path("values");
            if (!values.isArray() || values.isEmpty()) return null;

            List<Float> out = new ArrayList<>(values.size());
            for (JsonNode n : values) out.add((float) n.asDouble());
            return out;
        } catch (Exception e) {
            log.error("embed() error", e);
            return null;
        }
    }


    private static String jsonQuote(String s) {
        if (s == null) return "\"\"";
        return "\"" + s.replace("\\", "\\\\")
                .replace("\"", "\\\"")
                .replace("\n", "\\n")
                .replace("\r", "") + "\"";
    }
}
