# Sprint Contract - Iteration 1 (Full Build)

## Scope

전체 앱을 단일 스프린트로 구현합니다. (Opus 4.6의 긴 컨텍스트 유지 능력 활용)

- S1: Emergency Kill Switch
- S2: Progressive Rollout
- S3: User Targeting
- S4: A/B Test Banner
- Admin Console
- Docker Compose 인프라

## Deliverables

- [ ] Frontend: React + TypeScript + Vite + Tailwind 앱
- [ ] Backend: Spring Boot 결제/사용자 API
- [ ] Docker Compose: dd-agent + api-server + web-client
- [ ] 환경 변수 템플릿 (.env.example)

## Acceptance Criteria

### 기반 구조
- [ ] `npm run build` 성공 (TypeScript 컴파일 에러 없음)
- [ ] `npm run dev`로 로컬 실행 가능
- [ ] Flag key가 `constants/flags.ts`에 상수로 정의됨
- [ ] `FeatureBoundary` 컴포넌트가 flag 분기 처리

### S1: Kill Switch
- [ ] `feature-payment-v2` ON -> V2 결제 폼 표시
- [ ] `feature-payment-v2` OFF -> Legacy 결제 폼으로 폴백
- [ ] V2 결제 에러 시 `datadogRum.addError()` 호출
- [ ] Flag 전환 후 3초 내 UI 자동 반영

### S2: Progressive Rollout
- [ ] `new-ui-rollout` flag로 Old/New UI 분기
- [ ] 사용자 ID 기반 해시로 일관된 버킷 배정
- [ ] rollout % 시각적 표시

### S3: User Targeting
- [ ] 사용자 프리셋(VIP/Free) 선택 가능
- [ ] VIP 선택 시 프리미엄 대시보드 표시
- [ ] Free 선택 시 기본 대시보드 표시
- [ ] `datadogRum.setUser()` 호출

### S4: A/B Banner
- [ ] `enable-premium-banner` ON -> PremiumBanner (보라색)
- [ ] `enable-premium-banner` OFF -> StandardBanner (블루)
- [ ] 배너 노출/클릭 시 RUM action 전송

### Admin Console
- [ ] 모든 플래그 현재 값 실시간 표시
- [ ] 사용자 시뮬레이터 (프리셋 + 커스텀 입력)
- [ ] RUM 이벤트 수동 트리거 버튼

### Quality Gates
- [ ] `any` 타입 미사용
- [ ] `console.log` 미사용
- [ ] `TODO/FIXME` 주석 미잔존
- [ ] 환경 변수 하드코딩 없음
- [ ] `enableExperimentalFeatures: ['feature_flags']` 포함

## Definition of Done

모든 Acceptance Criteria 체크 + `npm run build` 성공 + pre-commit hook 통과
