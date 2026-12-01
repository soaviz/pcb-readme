# pcb-readme

**KiCad 보드를 위한 하드웨어 컨텍스트 컴파일러입니다.** `.kicad_pcb` 파일을 읽어 사람과 AI 에이전트가 보드를 이해하는 데 필요한 파일을 만듭니다. 하드웨어 패스포트(`hardware.json`), `HARDWARE.md`, `AGENTS.md`, README, BOM, 인터랙티브 뷰, 공유 카드입니다.

모든 값은 보드 파일에서 추출합니다. AI 모델을 쓰지 않고, 추론하지 않으며, 파일을 어디에도 업로드하지 않습니다.

**[라이브 데모 열기 →](https://soaviz.github.io/pcb-readme/?sample=pico-ice&lang=ko)**

## 지금 작동하는 것

- 인터랙티브 보드 뷰: 이동, 확대, 앞뒤 전환, 레이어, 부품 조회
- 보드 정보: 크기, 구리 층, 부품, 넷, 패드, 비아 수, 배선 길이, 최소 배선 폭
- `hardware.json`: 프로젝트, 출처와 라이선스, 파일 해시, 층별 배선, 크기별 비아, 넷과 패드, 부품 위치, BOM
- `HARDWARE.md`, `AGENTS.md`, `README.md`, `BOM.csv`, `board.svg` 내보내기와 zip 한 번에 받기
- GitHub, X, LinkedIn, Threads 크기의 프로젝트 카드
- 두 보드를 비아 수와 배선 길이로 비교
- GitHub 주소로 불러오기, 실패 시 원인 안내와 재시도
- 공개 동의와 AI 학습 동의를 분리한 선언. 내보낸 파일에만 기록됩니다.
- 같은 파일을 만드는 명령줄 도구

## 미리보기 브랜치 (아직 라이브 사이트에 없음)

`feat/circuit-awakening-studio` 브랜치에 있습니다. 병합은 별도 결정입니다.

- 스튜디오 모드: 한 보드를 열 가지 장면으로 봅니다. 부품과 넷의 그래프, 분리한 구리 층, `hardware.json`의 해당 줄, 두 리비전의 배선·배치 차이, 배선 밀도, 비아, 보드에서 계산한 그림, 안내 투어
- 스크롤하면 분해되는 랜딩 보드
- 모든 장면은 파일에 없는 것을 그대로 밝힙니다. 전류, 전압, 열, 타이밍은 어떤 장면에도 없습니다.
- 자세한 내용(영문): [docs/STUDIO.md](docs/STUDIO.md), [docs/QA_REPORT.md](docs/QA_REPORT.md)

`feat/roadmap-build` 브랜치에는 다음이 더 있습니다 (역시 라이브 사이트에는 없음).

- 랜딩 페이지의 자주 묻는 질문 17개 (영어·한국어, 검색 가능)
- 회로도 파일 읽기: 시트 이름과 심볼 필드, 직접 적어 둔 제조사 부품 번호. 패스포트 포맷 0.2
- XML 형식의 Eagle 보드 파일 읽기
- KiCad 9 보드 확인
- 리비전 비교 확장: 다르게 나뉜 배선 구분, 채움 영역 비교
- 에이전트용 질의: `pcb-readme query`, MCP 서버
- 푸시할 때마다 패스포트를 다시 만드는 GitHub Action
- 여러 보드의 관계를 보는 `pcb-readme galaxy` (명령줄만)
- PR로 참여하는 커뮤니티 갤러리 (현재 비어 있음), AI 학습 동의 제안서 (문서만)
- 큰 보드에서 회전 성능 개선

## 아직 만들지 않은 것 (로드맵)

- 수집 서비스와 공개 갤러리 백엔드. 지금은 어떤 데이터도 전송하지 않습니다.
- 회로도의 배선: 회로 기능, 핀 이름, 회로도 넷
- Altium, EasyEDA 가져오기
- 설계 규칙 검사, 시뮬레이션, 전기적 분석
- 갤럭시를 보는 웹 화면

## 사용법

1. <https://soaviz.github.io/pcb-readme/> 를 엽니다.
2. `.kicad_pcb` 파일을 놓거나 GitHub 주소를 붙여 넣습니다. 파일이 없으면 화면 아래 체험용 보드 6개 중 하나를 누릅니다.
3. 패스포트 파일과 카드를 받거나 zip으로 한 번에 받습니다.

```bash
npx github:soaviz/pcb-readme board.kicad_pcb -o out --repo https://github.com/OWNER/REPO --license MIT
npx github:soaviz/pcb-readme compare old.kicad_pcb new.kicad_pcb
```

## AI 에이전트를 위한 원칙

1. **추출만 하고 추론하지 않습니다.** `3V3`라는 넷은 이름이 `3V3`인 넷으로만 기록합니다. 전압은 파일에 없으므로 패스포트에도 없습니다.
2. **모르는 것을 명시합니다.** `not_in_this_file` 항목과 `AGENTS.md`가 보드 파일로 알 수 없는 것을 나열합니다.
3. **출처가 데이터와 함께 갑니다.** 저장소, 소유자가 밝힌 라이선스, 보드 파일의 SHA-256을 기록합니다.

## 한계

버전 0.2입니다. 2026년 11월 30일과 12월 1일에 AI 코딩 도구를 적극적으로 써서 만들었습니다. KiCad 5~8 형식의 보드 파일만 확인했고, 회로도는 읽지 않으며, 그림은 쇼케이스용입니다.

자세한 내용은 [영문 README](README.md)를 참고하세요. 라이선스는 MIT입니다.
