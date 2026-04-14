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
@RequestMapping("/api/v1/cleanup")
@CrossOrigin(origins = "*")
public class CleanupController {

    @Value("${datadog.api-key}")
    private String apiKey;

    @Value("${datadog.app-key}")
    private String appKey;

    @Value("${datadog.site:datadoghq.com}")
    private String site;

    private final RestTemplate restTemplate;

    public CleanupController() {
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

    @PostMapping
    public ResponseEntity<Map<String, Object>> cleanup() {
        List<String> results = new ArrayList<>();
        int flagsDeleted = 0;
        int appsDeleted = 0;

        try {
            // 1. Feature Flags 삭제 (archive)
            HttpEntity<Void> getEntity = new HttpEntity<>(authHeaders());
            ResponseEntity<Map> flagsResponse = restTemplate.exchange(
                apiBase() + "/api/v2/feature-flags",
                HttpMethod.GET, getEntity, Map.class
            );

            List<Map<String, Object>> flags = (List<Map<String, Object>>) flagsResponse.getBody().get("data");
            List<String> targetKeys = List.of(
                "feature-payment-v2", "new-ui-rollout-percent", "premium-feature", "enable-premium-banner"
            );

            for (Map<String, Object> flag : flags) {
                Map<String, Object> attrs = (Map<String, Object>) flag.get("attributes");
                String key = (String) attrs.get("key");
                String flagId = (String) flag.get("id");

                if (targetKeys.contains(key)) {
                    try {
                        restTemplate.exchange(
                            apiBase() + "/api/v2/feature-flags/" + flagId + "/archive",
                            HttpMethod.POST, new HttpEntity<>(authHeaders()), Map.class
                        );
                        flagsDeleted++;
                        results.add("Flag archived: " + key);
                    } catch (HttpClientErrorException e) {
                        results.add("Flag skip: " + key + " (" + e.getStatusCode() + ")");
                    }
                }
            }

            // 2. RUM Application 삭제
            ResponseEntity<Map> appsResponse = restTemplate.exchange(
                apiBase() + "/api/v2/rum/applications",
                HttpMethod.GET, getEntity, Map.class
            );

            List<Map<String, Object>> apps = (List<Map<String, Object>>) appsResponse.getBody().get("data");
            for (Map<String, Object> app : apps) {
                Map<String, Object> attrs = (Map<String, Object>) app.get("attributes");
                String name = (String) attrs.get("name");

                if ("FF Harness Demo".equals(name)) {
                    String appUuid = (String) app.get("id");
                    try {
                        restTemplate.exchange(
                            apiBase() + "/api/v2/rum/applications/" + appUuid,
                            HttpMethod.DELETE, new HttpEntity<>(authHeaders()), Map.class
                        );
                        appsDeleted++;
                        results.add("RUM App deleted: " + name);
                    } catch (HttpClientErrorException e) {
                        results.add("RUM App skip: " + name + " (" + e.getStatusCode() + ")");
                    }
                }
            }

            String message = String.format("Feature Flags %d개 삭제, RUM App %d개 삭제", flagsDeleted, appsDeleted);
            return ResponseEntity.ok(Map.of(
                "status", "ok",
                "message", message,
                "details", results
            ));

        } catch (Exception e) {
            return ResponseEntity.status(502).body(Map.of(
                "error", "클린업 실패: " + e.getMessage()
            ));
        }
    }
}
