# 최종 보고: Hardware Intelligence Workspace

2026년 12월 2일 · 브랜치 `feat/hardware-intelligence-workspace` (기반 `feat/open-core-saas`)

## 요약

PCB 시각화 도구 위에 흩어져 있던 엔진(패스포트, 근거 매핑, Net Trace, 비교, 인텐트, 프리플라이트, AI 컨텍스트, MCP 도구)을 하나의 **인텔리전스 워크스페이스**로 묶었습니다. 기존 엔진은 다시 쓰지 않았습니다. 연결에 필요한 부분만 새로 만들었습니다. Immersive, Engineering, Exhibition, Studio 모드와 기존 섹션은 모두 그대로 동작합니다.

## 구현 완료 (테스트 완료)

| 항목 | 내용 |
| --- | --- |
| 정보 구조 | Explore · Intelligence · Validate · Compare · Connect · Create · Export 7개 그룹, 15개 섹션. 기본 화면은 Overview |
| 공유 선택 | 보드 뷰, 스튜디오, 워크스페이스가 선택 저장소 하나를 같이 씀. 오른쪽 인스펙터는 모든 섹션에서 공통 |
| Overview | 9개 지표마다 구분(추출/측정)과 hardware.json 포인터. 종합 점수 대신 **소스 커버리지** 표 |
| 지식 그래프 | 노드 12종, 관계 12종. 모든 관계에 근거 id가 붙음. 같은 넷 이름(추출)과 그려진 구리 연결(측정, 요청 시)을 구분. 중복 참조는 회로도 심볼에 짝짓지 않음. 부분 그래프 JSON 내보내기 |
| 근거 탐색기 | 목록, 보드 도면, hardware.json 레코드가 양방향으로 선택됨. 모든 포인터를 실제로 해석하고, 값까지 대조한 경우에만 "일치"로 표시. 같은 레코드가 둘이면 "모호함"으로 표시 |
| 넷 탐색기 | 넷 이름이 같은 패드와 실제 구리가 닿은 패드를 따로 보여줌 |
| 질의 콘솔 | MCP 도구 17개를 브라우저에서 실행. 스키마로 인자를 검사하고 `{status, result, evidence, limitations}` 형태로 감쌈. 도구 자체의 답은 바꾸지 않음. 자유 텍스트와 AI 모델은 쓰지 않음 |
| 설계 분석 | 풋프린트별 개수, 앞/뒷면, 배치 칸, 레이어별 길이, 트랙 폭, 넷별 길이(측정과 추정을 다른 열로), 비아, 면적당 배선 길이(열·위험도 아님), 직접 지정한 영역 |
| Connect | 무엇이 검증됐는지 명시: 컨텍스트 도구는 개발 브랜치에만 있고 main에는 없음, 클라이언트 연결은 미검증. 도구 목록 |
| Create / Export | Circuit DNA, 전시, SVG 카드. 모든 내보내기 파일과 로컬 진화 패키지(원본 보드 텍스트는 기본 제외) |
| 랜딩 | 새 문구(Hardware, decoded. / evidence-linked context), "Open Intelligence Workspace" CTA, 내장 보드로 **실시간 계산하는** 4개 섹션 |

## 테스트

| 묶음 | Chromium | WebKit |
| --- | --- | --- |
| 단위 테스트 `npm test` | 138/138 (신규 17) | — |
| `e2e_intelligence.py` (신규, 시연 흐름 11단계) | 59/59 | 59/59 |
| `e2e_workspace.py` | 46/46 | 46/46 |
| `e2e.py` | 159/159 | 159/159 |
| `e2e_studio.py` (스튜디오 10개 장면) | 137/137 | 137/137 |

- 바꾼 단언문은 두 개입니다. 하나는 기본 화면이 Overview로 바뀌어 W02가 Explore를 먼저 클릭하도록 한 것입니다. 다른 하나는 랜딩 부제 문구를 새 문구로 바꾼 것입니다. 삭제하거나 조건을 느슨하게 한 단언문은 없습니다.
- 테스트가 실제 버그 하나를 잡았습니다. 뒷면에만 있는 패드의 ON_LAYER 관계가 존재하지 않는 근거를 가리키고 있었고, 수정했습니다.
- 성능: HackRF One(부품 418개, 저장소에는 넣지 않음)에서 그래프는 노드 3,003개·관계 8,536개이고 14 ms에 만들어집니다. 근거 레코드 9,880개 중 포인터 실패는 0개입니다.

## 배포와 커밋 일치 여부

| 대상 | 커밋 | 비고 |
| --- | --- | --- |
| Vercel Preview | `53fa3b2` (이 브랜치) | READY. https://pcb-readme-634ykmont-soavizs-projects.vercel.app (Vercel 로그인 보호) |
| Production pcb-readme.vercel.app | `af03522` (이 브랜치) | 2026-12-04 소유자 요청으로 반영. 이전 배포 `89a6b0f`(`feat/roadmap-build`)는 롤백 대상으로 남음. 운영 도메인에서 `e2e_intelligence.py` 59/59 |
| GitHub `main` | `1802f9c` | Production과 **다름**. PR #4~#9가 병합되기 전까지 공개 소스(main)와 배포본이 일치하지 않음 |

## 미검증

- 실제 MCP 클라이언트(Claude Code 등)로 연결한 세션은 검증하지 않았습니다. stdio 프로토콜은 기존 테스트가 확인합니다.
- Preview 페이지 내용은 직접 받아 보지 않았습니다. 보호된 배포라 열려면 공유 링크가 필요하고, 그러면 접근 범위가 넓어지기 때문입니다. 같은 커밋을 로컬에서 시험했습니다.
- 스크린리더는 자동 키보드·레이블 검사 외에는 확인하지 않았습니다.

## 미구현과 알려진 한계

- 자연어 질의는 만들지 않았습니다. 정형 질의만 받습니다(요청 사양의 "변환할 수 없으면 거절" 원칙).
- 요청 목록의 Evidence 노드와 `SUPPORTED_BY_EVIDENCE` 관계는 각 관계의 `evidenceId` 필드로 구현했습니다. 근거를 노드로 따로 만들면 그래프가 두 배로 커지기 때문입니다.
- 스루홀 패드의 내층 구리는 레이어별로 기록하지 않습니다(바깥 레이어만).
- 그래프는 선택한 항목 주변(1~2단계)만 그립니다. 패드가 많은 부품은 개수 제한과 "더 있음" 안내로 처리합니다.
- 사용자 가중치를 쓰는 AI Design Benchmark 모드는 만들지 않았습니다. 비교 결과에 순위를 매기지 않는다는 기존 원칙과 부딪히기 때문입니다.
- `feat/open-hardware-workbench`(PR #1)의 커밋 2개는 이 브랜치에 없습니다. index.html, style.css, e2e.py가 겹쳐서 따로 정리해야 합니다.

## 승인이 필요한 항목

- 병합("병합해" 지시 필요). 이 브랜치는 PR #4~#8 위에 쌓여 있습니다.
- 컨텍스트 도구가 들어간 릴리스. 릴리스가 있어야 MCP 설정이 그 버전을 가리킬 수 있습니다.
- 이 브랜치의 draft PR 생성 여부.

## 산출물

[HARDWARE_INTELLIGENCE.md](HARDWARE_INTELLIGENCE.md) · [INTELLIGENCE_ARCHITECTURE.md](INTELLIGENCE_ARCHITECTURE.md) · [INTELLIGENCE_DATA_CONTRACT.md](INTELLIGENCE_DATA_CONTRACT.md) · [INTELLIGENCE_QA_REPORT.md](INTELLIGENCE_QA_REPORT.md) · [`PROGRESS.json`](../PROGRESS.json) · 스크린샷과 27초 시연 영상: [`media/intelligence/`](media/intelligence/)
