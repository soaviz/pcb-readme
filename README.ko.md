# pcb-readme

**KiCad PCB 파일에서 저장소에 넣을 문서를 만듭니다.** 보드 배치를 살펴보고 부품을 찾거나 두 설계 버전을 비교하세요. 보드 도면, 부품표, 하드웨어 패스포트를 한 번에 내보낼 수 있습니다. 로컬 파일은 기기에서 처리합니다.

[예제 보드 열기](https://soaviz.github.io/pcb-readme/?sample=pico-ice&lang=ko) · [설계 버전 비교](https://soaviz.github.io/pcb-readme/?sample=pico-ice&vs=1&lang=ko) · [생성 파일 보기](docs/example/) · [English](README.md)

## 내 README에 보드 뷰어 연결하기

공개 GitHub 보드를 열고 **내 README에 보드 뷰어 연결 → 마크다운 복사**를 누르세요. 기존 README에 붙이면 누구나 배지를 눌러 해당 보드를 열 수 있습니다. 로컬 보드는 ZIP을 받아 공개할 파일만 골라 저장소에 넣을 수 있습니다.

[![PCB 열기](assets/view-pcb.svg)](https://soaviz.github.io/pcb-readme/?sample=pico-ice&lang=ko)

[갤러리에 보드 기여하기](CONTRIBUTING.md#add-a-board-to-the-gallery)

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

## 아직 만들지 않은 것 (로드맵)

- 수집 서비스와 공개 갤러리 백엔드. 지금은 어떤 데이터도 전송하지 않습니다.
- 회로도 읽기: 회로 기능, 핀 이름, 제조사 부품 번호
- Altium, Eagle, EasyEDA 가져오기
- 설계 규칙 검사와 전기적 분석
- 푸시할 때마다 파일을 다시 만드는 GitHub Action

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
