# pcb-readme

**모든 보드에는 README가 필요합니다.** KiCad 보드 파일 하나로 인터랙티브 쇼케이스 페이지, README, BOM, 공유 카드를 만듭니다. 브라우저에서 바로 실행되고, 의존성이 없으며, 파일을 어디에도 업로드하지 않습니다.

**[라이브 데모 열기 →](https://soaviz.github.io/pcb-readme/?sample=pico-ice&lang=ko)**

[![pcb-readme 화면](docs/screenshot.png)](https://soaviz.github.io/pcb-readme/?sample=pico-ice&lang=ko)

## 왜 만들었나

오픈 하드웨어 저장소는 대부분 사진 한 장만 있거나 아무것도 없습니다. 실제 보드를 보려면 KiCad를 설치하고 파일을 열어야 합니다. 소프트웨어는 README가 자동으로 보이는데, 보드는 그렇지 않습니다.

## 무엇을 주나

- **인터랙티브 보드 뷰**: 이동, 확대, 뒷면 전환, 레이어 켜고 끄기, 부품 정보 확인
- **보드 정보**: 크기, 구리 층, 부품 수, 넷, 패드, 비아 수, 배선 길이, 최소 배선 폭
- **BOM**: 값과 패키지로 묶고 보드 위 부품과 연결
- **README.md**: 보드 이미지, 정보 표, BOM이 들어간 완성본
- **공유 카드**: SNS와 링크 미리보기용 1200 × 630 PNG
- **보드 비교**: 두 리비전, 또는 수동 배선과 자동 배선 결과를 비아 수와 배선 길이 기준으로 비교

## 사용법

1. <https://soaviz.github.io/pcb-readme/> 를 엽니다.
2. `.kicad_pcb` 파일을 놓거나 GitHub 주소를 붙여 넣습니다.
3. README를 복사하고, SVG와 공유 카드, BOM을 내려받습니다.

명령줄에서는 Node 18 이상에서 설치 없이 실행합니다.

```bash
npx github:soaviz/pcb-readme board.kicad_pcb -o out
npx github:soaviz/pcb-readme compare old.kicad_pcb new.kicad_pcb
```

## 아직 하지 않는 것

버전 0.1입니다. AI 코딩 도구를 적극적으로 써서 하루 만에 만들었습니다.

- KiCad 5~9의 `.kicad_pcb`만 지원합니다.
- 회로도는 읽지 않습니다. BOM은 보드 위 풋프린트에서 만듭니다.
- 쇼케이스용 그림입니다. 제작 검증용이 아닙니다.
- 설계 규칙 검사와 전기적 분석은 하지 않습니다.

자세한 내용은 [영문 README](README.md)를 참고하세요. 라이선스는 MIT입니다.
