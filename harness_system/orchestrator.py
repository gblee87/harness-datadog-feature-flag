#!/usr/bin/env python3
"""
Datadog Feature Flag Harness Orchestrator

3중 에이전트(Planner, Generator, Evaluator)를 파일 기반 프로토콜로 조율합니다.

Flow:
  1. Planner  -> workspace/plan.md
  2. Generator <-> Evaluator (스프린트 계약 협상)
  3. Generator -> workspace/app/ (구현)
  4. Evaluator -> workspace/eval_report.md (평가)
  5. 반복 (최대 MAX_ITERATIONS) 또는 조기 종료

Reference: https://www.anthropic.com/engineering/harness-design-long-running-apps
"""

import os
import json
import subprocess
import sys
import time
from pathlib import Path
from datetime import datetime

# ──────────────────────────────────────────────
# Configuration
# ──────────────────────────────────────────────

PROJECT_ROOT = Path(__file__).resolve().parent.parent
WORKSPACE = PROJECT_ROOT / "workspace"
HARNESS_DIR = PROJECT_ROOT / "harness_system"

AGENT_MD = PROJECT_ROOT / "agent.md"
SKILLS_DIR = PROJECT_ROOT / "skills"
CONTRACTS_DIR = PROJECT_ROOT / "contracts"

MAX_ITERATIONS = 5
PASS_THRESHOLD = 8.0  # 4개 기준 모두 이 점수 이상이면 조기 종료
STALE_ISSUE_LIMIT = 3  # 동일 이슈 N회 반복 시 전략 변경

# Agent prompts
PLANNER_PROMPT = HARNESS_DIR / "1_planner_prompt.md"
GENERATOR_PROMPT = HARNESS_DIR / "2_generator_prompt.md"
EVALUATOR_PROMPT = HARNESS_DIR / "3_evaluator_prompt.md"

# Workspace files (에이전트 간 통신 채널)
PLAN_FILE = WORKSPACE / "plan.md"
CONTRACT_FILE = WORKSPACE / "sprint_contract.md"
EVAL_REPORT = WORKSPACE / "eval_report.md"
ITERATION_LOG = WORKSPACE / "iteration_log.md"
FINAL_VERDICT = WORKSPACE / "final_verdict.md"


# ──────────────────────────────────────────────
# Helpers
# ──────────────────────────────────────────────

def log(message: str, level: str = "INFO") -> None:
    """Timestamped logging."""
    timestamp = datetime.now().strftime("%H:%M:%S")
    prefix = {"INFO": "📋", "WARN": "⚠️", "ERROR": "❌", "OK": "✅", "AGENT": "🤖"}
    icon = prefix.get(level, "📋")
    print(f"[{timestamp}] {icon} {message}")


def ensure_workspace() -> None:
    """workspace 디렉토리와 필수 파일 초기화."""
    WORKSPACE.mkdir(exist_ok=True)
    CONTRACTS_DIR.mkdir(exist_ok=True)

    if not ITERATION_LOG.exists():
        ITERATION_LOG.write_text(
            "# Iteration Log\n\n"
            "| Iter | Phase | Timestamp | Result |\n"
            "|------|-------|-----------|--------|\n"
        )


def read_file(path: Path) -> str:
    """파일 읽기 (없으면 빈 문자열)."""
    if path.exists():
        return path.read_text(encoding="utf-8")
    return ""


def append_log(iteration: int, phase: str, result: str) -> None:
    """iteration_log.md에 행 추가."""
    timestamp = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    line = f"| {iteration} | {phase} | {timestamp} | {result} |\n"
    with open(ITERATION_LOG, "a", encoding="utf-8") as f:
        f.write(line)


def call_agent(prompt_file: Path, context_files: list[Path], output_hint: str) -> str:
    """
    Claude CLI를 통해 에이전트를 호출합니다.

    실제 사용 시 아래 중 하나로 교체:
      - Anthropic API (Messages API)
      - Claude Code CLI (`claude` command)
      - LangChain / LangGraph agent

    이 함수는 파일 기반 프로토콜의 인터페이스만 정의합니다.
    """
    # 프롬프트 조립
    system_prompt = read_file(AGENT_MD)
    agent_prompt = read_file(prompt_file)

    context_parts = []
    for cf in context_files:
        content = read_file(cf)
        if content:
            context_parts.append(f"--- {cf.name} ---\n{content}")

    full_prompt = f"""
{system_prompt}

{agent_prompt}

## Context Files

{chr(10).join(context_parts)}

## Task

{output_hint}
"""

    # ─── Option A: Claude Code CLI ───
    # subprocess를 통해 `claude` CLI를 호출합니다.
    try:
        result = subprocess.run(
            [
                "claude",
                "--print",          # 비대화형 출력
                "--model", "opus",
                "--max-turns", "10",
                prompt_to_arg(full_prompt),
            ],
            capture_output=True,
            text=True,
            timeout=600,  # 10분 타임아웃
            cwd=str(PROJECT_ROOT),
        )

        if result.returncode != 0:
            log(f"Agent error: {result.stderr[:200]}", "ERROR")
            return ""

        return result.stdout

    except FileNotFoundError:
        log("Claude CLI not found. Using placeholder mode.", "WARN")
        return f"[PLACEHOLDER] Agent output for: {output_hint}"

    except subprocess.TimeoutExpired:
        log("Agent call timed out (10min)", "ERROR")
        return ""


def prompt_to_arg(prompt: str) -> str:
    """긴 프롬프트를 임시 파일로 저장하고 경로를 반환."""
    tmp = WORKSPACE / ".tmp_prompt.md"
    tmp.write_text(prompt, encoding="utf-8")
    return f"--prompt-file={tmp}"


def parse_scores(eval_content: str) -> dict[str, float]:
    """eval_report.md에서 점수 파싱."""
    scores = {}
    criteria_map = {
        "Feature Flag 통합 깊이": "ff_integration",
        "기능 완성도": "functionality",
        "UI/UX 품질": "ui_ux",
        "코드 품질": "code_quality",
    }

    for line in eval_content.split("\n"):
        for kr_name, key in criteria_map.items():
            if kr_name in line:
                # "| Feature Flag 통합 깊이 | 7/10 | ..." 형태에서 점수 추출
                parts = line.split("|")
                for part in parts:
                    part = part.strip()
                    if "/" in part and part[0].isdigit():
                        try:
                            score = float(part.split("/")[0])
                            scores[key] = score
                        except ValueError:
                            pass
    return scores


def check_pass(scores: dict[str, float]) -> bool:
    """모든 기준이 PASS_THRESHOLD 이상인지 확인."""
    if len(scores) < 4:
        return False
    return all(s >= PASS_THRESHOLD for s in scores.values())


def detect_stale_issues(current_report: str, history: list[str]) -> list[str]:
    """동일 이슈가 반복되는지 탐지."""
    # 간단한 키워드 매칭 (실제 구현 시 semantic 비교 권장)
    stale = []
    current_issues = extract_issue_titles(current_report)

    for issue in current_issues:
        count = sum(1 for h in history if issue.lower() in h.lower())
        if count >= STALE_ISSUE_LIMIT - 1:  # 이번 포함 N회
            stale.append(issue)

    return stale


def extract_issue_titles(report: str) -> list[str]:
    """eval_report에서 이슈 제목 추출."""
    titles = []
    for line in report.split("\n"):
        line = line.strip()
        if line.startswith("1. **") or line.startswith("2. **") or line.startswith("3. **"):
            # "1. **이슈 제목**" 형태
            start = line.find("**") + 2
            end = line.find("**", start)
            if end > start:
                titles.append(line[start:end])
    return titles


def archive_contract(iteration: int) -> None:
    """스프린트 계약을 contracts/ 디렉토리에 아카이브."""
    if CONTRACT_FILE.exists():
        dest = CONTRACTS_DIR / f"sprint_contract_iter{iteration}.md"
        dest.write_text(CONTRACT_FILE.read_text(encoding="utf-8"), encoding="utf-8")


# ──────────────────────────────────────────────
# Orchestration Phases
# ──────────────────────────────────────────────

def phase_plan(user_request: str) -> bool:
    """Phase 1: Planner가 제품 사양을 작성."""
    log("Phase 1: Planning", "AGENT")

    output = call_agent(
        prompt_file=PLANNER_PROMPT,
        context_files=[
            AGENT_MD,
            *SKILLS_DIR.glob("*.md"),
        ],
        output_hint=f"사용자 요구사항: {user_request}\n\nworkspace/plan.md에 제품 사양을 작성하세요.",
    )

    if not output or "[PLACEHOLDER]" in output:
        log("Planner output empty, writing placeholder plan", "WARN")
        PLAN_FILE.write_text(f"# Plan\n\nUser request: {user_request}\n\n(Planner output pending)")
        return True

    # Planner가 직접 plan.md에 쓰거나, output을 파일로 저장
    if not PLAN_FILE.exists():
        PLAN_FILE.write_text(output, encoding="utf-8")

    append_log(0, "PLAN", "Product spec generated")
    log("Plan created -> workspace/plan.md", "OK")
    return True


def phase_contract_negotiation(iteration: int) -> bool:
    """Generator와 Evaluator 간 스프린트 계약 협상."""
    log(f"Iteration {iteration}: Contract Negotiation", "AGENT")

    max_rounds = 3

    for round_num in range(1, max_rounds + 1):
        log(f"  Negotiation round {round_num}/{max_rounds}")

        # Generator가 계약 제안
        call_agent(
            prompt_file=GENERATOR_PROMPT,
            context_files=[PLAN_FILE, EVAL_REPORT],
            output_hint=f"Iteration {iteration}의 스프린트 계약을 workspace/sprint_contract.md에 제안하세요.",
        )

        # Evaluator가 계약 검토
        review = call_agent(
            prompt_file=EVALUATOR_PROMPT,
            context_files=[PLAN_FILE, CONTRACT_FILE],
            output_hint="스프린트 계약을 검토하세요. Acceptance Criteria가 검증 가능한지 확인하고, 수정이 필요하면 workspace/sprint_contract.md를 업데이트하세요.",
        )

        if "APPROVED" in review.upper() or round_num == max_rounds:
            break

    archive_contract(iteration)
    append_log(iteration, "CONTRACT", f"Negotiated in {round_num} round(s)")
    log(f"Contract agreed -> workspace/sprint_contract.md", "OK")
    return True


def phase_generate(iteration: int) -> bool:
    """Generator가 코드 구현."""
    log(f"Iteration {iteration}: Generating code", "AGENT")

    call_agent(
        prompt_file=GENERATOR_PROMPT,
        context_files=[
            PLAN_FILE,
            CONTRACT_FILE,
            EVAL_REPORT,
            *SKILLS_DIR.glob("*.md"),
        ],
        output_hint=f"Iteration {iteration}: 스프린트 계약에 따라 workspace/app/ 에 코드를 구현하세요. 완료 후 sprint_contract.md의 체크리스트를 업데이트하세요.",
    )

    append_log(iteration, "GENERATE", "Code implementation complete")
    log(f"Code generated -> workspace/app/", "OK")
    return True


def phase_evaluate(iteration: int, eval_history: list[str]) -> dict:
    """Evaluator가 구현을 평가."""
    log(f"Iteration {iteration}: Evaluating", "AGENT")

    call_agent(
        prompt_file=EVALUATOR_PROMPT,
        context_files=[
            PLAN_FILE,
            CONTRACT_FILE,
            *SKILLS_DIR.glob("*.md"),
        ],
        output_hint=f"Iteration {iteration}: workspace/app/ 의 구현을 테스트하고 workspace/eval_report.md에 평가 결과를 작성하세요.",
    )

    eval_content = read_file(EVAL_REPORT)
    scores = parse_scores(eval_content)
    passed = check_pass(scores)
    stale_issues = detect_stale_issues(eval_content, eval_history)

    avg_score = sum(scores.values()) / len(scores) if scores else 0

    append_log(
        iteration,
        "EVALUATE",
        f"Avg={avg_score:.1f}/10 | Pass={passed} | Stale={len(stale_issues)}"
    )

    log(f"Scores: {json.dumps(scores, indent=2)}", "INFO")
    log(f"Average: {avg_score:.1f}/10 | Pass: {passed}", "OK" if passed else "WARN")

    if stale_issues:
        log(f"Stale issues detected ({len(stale_issues)}): {stale_issues}", "WARN")

    return {
        "scores": scores,
        "passed": passed,
        "stale_issues": stale_issues,
        "avg_score": avg_score,
        "raw": eval_content,
    }


def phase_orchestrator_intervention(iteration: int, stale_issues: list[str]) -> None:
    """동일 이슈 반복 시 Orchestrator가 전략 변경 지시."""
    log(f"Orchestrator intervention at iteration {iteration}", "WARN")

    intervention = (
        f"# Orchestrator Intervention - Iteration {iteration}\n\n"
        f"다음 이슈가 {STALE_ISSUE_LIMIT}회 이상 반복되고 있습니다:\n\n"
    )
    for issue in stale_issues:
        intervention += f"- **{issue}**\n"

    intervention += (
        "\n## 지시사항\n\n"
        "기존 접근 방식으로는 해결되지 않습니다. 다음 중 하나를 선택하세요:\n\n"
        "1. **재설계**: 해당 컴포넌트/모듈의 구조를 근본적으로 변경\n"
        "2. **범위 축소**: 해당 기능의 스코프를 줄이고 핵심만 구현\n"
        "3. **대체 구현**: 완전히 다른 라이브러리/패턴으로 교체\n\n"
        "선택한 전략과 근거를 sprint_contract.md 상단에 명시하세요.\n"
    )

    intervention_file = WORKSPACE / "orchestrator_intervention.md"
    intervention_file.write_text(intervention, encoding="utf-8")
    append_log(iteration, "INTERVENE", f"Strategy change required for {len(stale_issues)} stale issue(s)")


def write_final_verdict(iteration: int, eval_result: dict) -> None:
    """최종 판정 파일 작성."""
    verdict = (
        f"# Final Verdict\n\n"
        f"## Result\n\n"
        f"- **Total Iterations**: {iteration}\n"
        f"- **Final Average Score**: {eval_result['avg_score']:.1f}/10\n"
        f"- **Status**: {'PASS ✅' if eval_result['passed'] else 'MAX_ITERATIONS_REACHED ⚠️'}\n\n"
        f"## Final Scores\n\n"
        f"| Criteria | Score |\n"
        f"|----------|-------|\n"
    )
    for k, v in eval_result["scores"].items():
        verdict += f"| {k} | {v}/10 |\n"

    verdict += f"\n## Timestamp\n\n{datetime.now().isoformat()}\n"

    FINAL_VERDICT.write_text(verdict, encoding="utf-8")
    log(f"Final verdict written -> workspace/final_verdict.md", "OK")


# ──────────────────────────────────────────────
# Main Loop
# ──────────────────────────────────────────────

def run(user_request: str) -> None:
    """하네스 메인 루프."""
    log("=" * 60)
    log("Datadog Feature Flag Harness - Starting")
    log(f"Max iterations: {MAX_ITERATIONS}")
    log(f"Pass threshold: {PASS_THRESHOLD}/10 (all criteria)")
    log("=" * 60)

    ensure_workspace()

    # Phase 1: Planning
    if not PLAN_FILE.exists():
        phase_plan(user_request)
    else:
        log("Existing plan found, skipping planning phase", "INFO")

    eval_history: list[str] = []

    # Phase 2-4: Generate -> Evaluate -> Iterate
    for iteration in range(1, MAX_ITERATIONS + 1):
        log(f"\n{'─' * 40}")
        log(f"ITERATION {iteration}/{MAX_ITERATIONS}")
        log(f"{'─' * 40}")

        # 스프린트 계약 협상
        phase_contract_negotiation(iteration)

        # 코드 생성
        phase_generate(iteration)

        # 평가
        eval_result = phase_evaluate(iteration, eval_history)
        eval_history.append(eval_result["raw"])

        # 조기 종료 조건: 모든 기준 PASS_THRESHOLD 이상
        if eval_result["passed"]:
            log(f"All criteria passed at iteration {iteration}!", "OK")
            write_final_verdict(iteration, eval_result)
            break

        # Orchestrator 개입: 동일 이슈 반복
        if eval_result["stale_issues"]:
            phase_orchestrator_intervention(iteration, eval_result["stale_issues"])

    else:
        # MAX_ITERATIONS 도달
        log(f"Max iterations ({MAX_ITERATIONS}) reached", "WARN")
        write_final_verdict(MAX_ITERATIONS, eval_result)

    log("\n" + "=" * 60)
    log("Harness complete. Check workspace/ for all artifacts.")
    log("=" * 60)


# ──────────────────────────────────────────────
# Entry Point
# ──────────────────────────────────────────────

if __name__ == "__main__":
    if len(sys.argv) > 1:
        request = " ".join(sys.argv[1:])
    else:
        request = (
            "Datadog Feature Flag + RUM 통합 데모 애플리케이션을 만들어주세요. "
            "Kill Switch, Progressive Rollout, User Targeting, A/B Test 4가지 시나리오를 포함하고, "
            "Admin Console에서 실시간으로 플래그 상태를 모니터링할 수 있어야 합니다."
        )

    run(request)
