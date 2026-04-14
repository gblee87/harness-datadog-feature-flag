package com.demo.ffharness.controller;

import org.apache.hc.client5.http.impl.classic.CloseableHttpClient;
import org.apache.hc.client5.http.impl.classic.HttpClients;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.*;
import org.springframework.http.client.HttpComponentsClientHttpRequestFactory;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.client.HttpClientErrorException;
import org.springframework.web.client.RestTemplate;

import java.util.*;

@SuppressWarnings("unchecked")
@RestController
@RequestMapping("/api/v1/flags")
@CrossOrigin(origins = "*")
public class FlagController {

    @Value("${datadog.api-key}")
    private String apiKey;

    @Value("${datadog.app-key}")
    private String appKey;

    @Value("${datadog.site:datadoghq.com}")
    private String site;

    @Value("${datadog.env:demo}")
    private String ddEnv;

    private String targetEnvId;
    private List<String> allEnvIds;
    private final RestTemplate restTemplate;

    public FlagController() {
        CloseableHttpClient httpClient = HttpClients.createDefault();
        HttpComponentsClientHttpRequestFactory factory = new HttpComponentsClientHttpRequestFactory(httpClient);
        this.restTemplate = new RestTemplate(factory);
    }

    private String apiBase() {
        return "https://api." + site;
    }

    private HttpHeaders authHeaders() {
        HttpHeaders headers = new HttpHeaders();
        headers.set("DD-API-KEY", apiKey);
        headers.set("DD-APPLICATION-KEY", appKey);
        headers.set("Accept", "application/json");
        headers.setContentType(MediaType.APPLICATION_JSON);
        return headers;
    }

    /** 모든 환경 ID를 조회하여 캐시 */
    private List<String> getAllEnvIds() {
        if (allEnvIds != null) return allEnvIds;
        allEnvIds = new ArrayList<>();
        try {
            HttpEntity<Void> entity = new HttpEntity<>(authHeaders());
            ResponseEntity<Map> response = restTemplate.exchange(
                apiBase() + "/api/v2/feature-flags/environments",
                HttpMethod.GET, entity, Map.class
            );
            List<Map<String, Object>> envs = (List<Map<String, Object>>) response.getBody().get("data");
            for (Map<String, Object> env : envs) {
                allEnvIds.add((String) env.get("id"));
            }
        } catch (Exception ignored) {
        }
        return allEnvIds;
    }

    /** ddEnv 매칭 환경 (precompute용) */
    private String getTargetEnvId() {
        if (targetEnvId != null) return targetEnvId;
        try {
            HttpEntity<Void> entity = new HttpEntity<>(authHeaders());
            ResponseEntity<Map> response = restTemplate.exchange(
                apiBase() + "/api/v2/feature-flags/environments",
                HttpMethod.GET, entity, Map.class
            );
            List<Map<String, Object>> envs = (List<Map<String, Object>>) response.getBody().get("data");
            for (Map<String, Object> env : envs) {
                Map<String, Object> attrs = (Map<String, Object>) env.get("attributes");
                List<String> queries = (List<String>) attrs.get("queries");
                if (queries != null && queries.contains(ddEnv)) {
                    targetEnvId = (String) env.get("id");
                    return targetEnvId;
                }
            }
            if (!envs.isEmpty()) {
                targetEnvId = (String) envs.get(0).get("id");
            }
        } catch (Exception ignored) {
        }
        return targetEnvId;
    }

    private Map<String, Object> findFlag(String key) {
        HttpEntity<Void> entity = new HttpEntity<>(authHeaders());
        ResponseEntity<Map> response = restTemplate.exchange(
            apiBase() + "/api/v2/feature-flags?key=" + key,
            HttpMethod.GET, entity, Map.class
        );
        List<Map<String, Object>> data = (List<Map<String, Object>>) response.getBody().get("data");
        if (data == null) return null;
        for (Map<String, Object> flag : data) {
            Map<String, Object> attrs = (Map<String, Object>) flag.get("attributes");
            if (key.equals(attrs.get("key"))) {
                return flag;
            }
        }
        return null;
    }

    /** flag의 Production 환경 정보에서 default_allocation_key 추출 */
    private String getDefaultAllocationKey(Map<String, Object> attrs, String envId) {
        List<Map<String, Object>> envs = (List<Map<String, Object>>) attrs.get("feature_flag_environments");
        if (envs == null) return "allocation-default";
        for (Map<String, Object> env : envs) {
            if (envId.equals(env.get("environment_id"))) {
                String key = (String) env.get("default_allocation_key");
                return key != null ? key : "allocation-default";
            }
        }
        return "allocation-default";
    }

    // ──────────────────────────────────────────
    // GET /api/v1/flags/status — 실제 Datadog 리소스 존재 여부 확인
    // ──────────────────────────────────────────
    @GetMapping("/status")
    public ResponseEntity<Map<String, Object>> getStatus() {
        int flagCount = 0;
        int rumAppCount = 0;
        boolean connected = false;

        try {
            HttpEntity<Void> entity = new HttpEntity<>(authHeaders());

            // Flag 수 확인 (active만)
            ResponseEntity<Map> flagsResp = restTemplate.exchange(
                apiBase() + "/api/v2/feature-flags", HttpMethod.GET, entity, Map.class
            );
            List<Map<String, Object>> flagData = (List<Map<String, Object>>) flagsResp.getBody().get("data");
            if (flagData != null) {
                for (Map<String, Object> f : flagData) {
                    Map<String, Object> attrs = (Map<String, Object>) f.get("attributes");
                    if (attrs.get("archived_at") == null) flagCount++;
                }
            }

            // RUM App 확인
            ResponseEntity<Map> appsResp = restTemplate.exchange(
                apiBase() + "/api/v2/rum/applications", HttpMethod.GET, entity, Map.class
            );
            List<Map<String, Object>> appData = (List<Map<String, Object>>) appsResp.getBody().get("data");
            if (appData != null) {
                for (Map<String, Object> a : appData) {
                    Map<String, Object> attrs = (Map<String, Object>) a.get("attributes");
                    if ("FF Harness Demo".equals(attrs.get("name"))) rumAppCount++;
                }
            }

            connected = flagCount > 0 && rumAppCount > 0;
        } catch (Exception ignored) {
        }

        return ResponseEntity.ok(Map.of(
            "connected", connected,
            "flagCount", flagCount,
            "rumAppCount", rumAppCount
        ));
    }

    // ──────────────────────────────────────────
    // GET /api/v1/flags
    // ──────────────────────────────────────────
    @GetMapping
    public ResponseEntity<Map<String, Object>> listFlags() {
        try {
            HttpEntity<Void> entity = new HttpEntity<>(authHeaders());
            ResponseEntity<Map> response = restTemplate.exchange(
                apiBase() + "/api/v2/feature-flags",
                HttpMethod.GET, entity, Map.class
            );
            return ResponseEntity.ok(response.getBody());
        } catch (Exception e) {
            return ResponseEntity.status(502).body(Map.of("error", "Failed to fetch flags: " + e.getMessage()));
        }
    }

    // ──────────────────────────────────────────
    // PUT /api/v1/flags/{key}
    // Body: { "variant_key": "enabled" | "disabled" | "pct-10" | ... }
    // ──────────────────────────────────────────
    @PutMapping("/{key}")
    public ResponseEntity<Map<String, Object>> updateFlag(@PathVariable String key,
                                                          @RequestBody Map<String, String> body) {
        try {
            String variantKey = body.get("variant_key");
            if (variantKey == null || variantKey.isEmpty()) {
                return ResponseEntity.badRequest().body(Map.of("error", "variant_key is required"));
            }

            Map<String, Object> flag = findFlag(key);
            if (flag == null) {
                return ResponseEntity.status(404).body(Map.of("error", "Flag not found: " + key));
            }

            String flagId = (String) flag.get("id");
            Map<String, Object> attrs = (Map<String, Object>) flag.get("attributes");
            String valueType = (String) attrs.get("value_type");
            String envId = getTargetEnvId();

            if (envId == null) {
                return ResponseEntity.status(502).body(Map.of("error", "No environment found"));
            }

            // Boolean flag: "disabled" → disable env, "enabled" → enable env + set allocation
            if ("BOOLEAN".equals(valueType) && "disabled".equals(variantKey)) {
                disableEnv(flagId, envId);
                return ResponseEntity.ok(Map.of("status", "ok", "flag", key, "action", "disabled"));
            }

            // Enable environment first
            enableEnv(flagId, envId);

            // Set allocation weights so the target variant gets 100%
            String allocKey = getDefaultAllocationKey(attrs, envId);
            setAllocationWeight(flagId, envId, variantKey, attrs, allocKey);

            return ResponseEntity.ok(Map.of("status", "ok", "flag", key, "variant_key", variantKey));
        } catch (Exception e) {
            return ResponseEntity.status(502).body(Map.of("error", "Failed to update flag: " + e.getMessage()));
        }
    }

    // ──────────────────────────────────────────
    // POST /api/v1/flags/{key}/reset
    // ──────────────────────────────────────────
    @PostMapping("/{key}/reset")
    public ResponseEntity<Map<String, Object>> resetFlag(@PathVariable String key) {
        Map<String, String> defaults = Map.of(
            "feature-payment-v2", "disabled",
            "new-ui-rollout-percent", "pct-0",
            "premium-feature", "disabled",
            "enable-premium-banner", "disabled"
        );
        return updateFlag(key, Map.of("variant_key", defaults.getOrDefault(key, "disabled")));
    }

    // ──── Helpers ────

    private void enableEnv(String flagId, String envId) {
        try {
            String url = apiBase() + "/api/v2/feature-flags/" + flagId + "/environments/" + envId + "/enable";
            restTemplate.exchange(url, HttpMethod.POST, new HttpEntity<>(authHeaders()), Map.class);
        } catch (HttpClientErrorException ignored) {
            // 이미 enabled면 409 — 무시
        }
    }

    private void disableEnv(String flagId, String envId) {
        try {
            String url = apiBase() + "/api/v2/feature-flags/" + flagId + "/environments/" + envId + "/disable";
            restTemplate.exchange(url, HttpMethod.POST, new HttpEntity<>(authHeaders()), Map.class);
        } catch (HttpClientErrorException ignored) {
            // 이미 disabled면 409 — 무시
        }
    }

    private void setAllocationWeight(String flagId, String envId, String targetVariantKey,
                                     Map<String, Object> attrs, String allocKey) {
        List<Map<String, Object>> variants = (List<Map<String, Object>>) attrs.get("variants");
        List<Map<String, Object>> weights = new ArrayList<>();

        for (Map<String, Object> v : variants) {
            String vKey = (String) v.get("key");
            String vId = (String) v.get("id");
            double weight = vKey.equals(targetVariantKey) ? 100.0 : 0.0;
            weights.add(Map.of("variant_id", vId, "value", weight));
        }

        // 매번 고유한 allocation key를 생성하여 409 충돌 방지
        String uniqueAllocKey = allocKey + "-" + UUID.randomUUID().toString().substring(0, 8);

        Map<String, Object> allocAttrs = new HashMap<>(Map.of(
            "key", uniqueAllocKey,
            "name", "Default",
            "type", "FEATURE_GATE",
            "targeting_rules", List.of(),
            "variant_weights", weights
        ));

        Map<String, Object> allocation = new HashMap<>();
        allocation.put("type", "allocations");
        allocation.put("attributes", allocAttrs);

        String url = apiBase() + "/api/v2/feature-flags/" + flagId + "/environments/" + envId + "/allocations";
        HttpEntity<Map<String, Object>> entity = new HttpEntity<>(Map.of("data", List.of(allocation)), authHeaders());
        restTemplate.exchange(url, HttpMethod.PUT, entity, Map.class);
    }
}
