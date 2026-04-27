# lofin-api-mcp

[지방재정365](https://www.lofin365.go.kr) OpenAPI 146개 데이터셋을 [MCP(Model Context Protocol)](https://modelcontextprotocol.io)로 통합 조회하는 서버입니다.

Claude Desktop, VS Code MCP 등 MCP 호환 클라이언트에서 자연어로 한국 지방자치단체의 재정 데이터를 조회·분석할 수 있습니다.

## 주요 도구 3개

| 도구 | 역할 |
|---|---|
| `fiscal_guide` | 사용법 안내 — Two-Step Retrieval 패턴, 카테고리, 에러코드, 예시 |
| `fiscal_search` | 146개 카탈로그에서 키워드/카테고리/연도로 API 검색 |
| `fiscal_query` | 실제 데이터 조회 (지방재정365 OpenAPI 호출) |

## 카탈로그 통계

- **API 146개**, 27개 카테고리
- 주요 카테고리: 재정운용계획(22), 재정지표(12), 지역통합재정통계(11), 주요예산집행결과(10), ...
- 각 API에 서비스코드/엔드포인트/검색파라미터/출력컬럼/설명 모두 포함

## 설치

```bash
git clone https://github.com/yangheeseok1/lofin-api-mcp.git
cd lofin-api-mcp
npm install
npm run build
```

## 인증키 발급

지방재정365 OpenAPI는 인증키가 필요합니다 (한 키로 146개 모두 사용 가능).

1. https://lofin.mois.go.kr/portal/user/openApi.do 접속
2. 회원가입 후 OpenAPI 인증키 신청
3. `.env` 파일 생성:

```bash
cp .env.example .env
# .env 파일 수정 — LOFIN_API_KEY=발급받은_키
```

## Claude Desktop 연동

`claude_desktop_config.json`에 추가:

**Windows:** `%APPDATA%\Claude\claude_desktop_config.json`
**macOS:** `~/Library/Application Support/Claude/claude_desktop_config.json`

```json
{
  "mcpServers": {
    "lofin": {
      "command": "node",
      "args": ["C:\\path\\to\\lofin-api-mcp\\dist\\index.js"],
      "env": {
        "LOFIN_API_KEY": "발급받은_인증키"
      }
    }
  }
}
```

Claude Desktop 재시작 후 `fiscal_guide`/`fiscal_search`/`fiscal_query` 도구가 활성화됩니다.

## 사용 예시

### 자연어 요청

> "2024년 대전광역시의 물 관련 예산을 분야·부문·세부사업별로 정리해줘"

LLM이 다음 순서로 자동 처리:
1. `fiscal_guide({ topic: 'overview' })` — Two-Step Retrieval 원칙 확인
2. `fiscal_search({ q: '기능별' })` — `AIDFA`(구조별 기능별 세출예산) 등 후보 발견
3. `fiscal_query({ code: 'JEDHI', params: { fyr: 2024 } })` — 대전 wa_laf_cd=3000000 추출
4. `fiscal_query({ code: 'AIDFA', params: { fyr: 2024, wa_laf_cd: '3000000' } })` — 분야·부문 합계
5. `fiscal_query({ code: 'QWGJK', params: { fyr: 2024, wa_laf_cd: '3000000', exe_ymd: '20241226' } })` — 세부사업명
6. 응답 정리 → 자연어 보고서

### 직접 호출 (테스트용)

```bash
npm run dev   # tsx로 직접 실행
```

## 핵심 설계: Two-Step Retrieval

지방재정 데이터는 **지자체별로 사업명이 다르고, 연도별로 분류 코드가 바뀝니다.** LLM이 한 번에 정답을 추측하면 환각·누락이 발생합니다.

이 도구는 항상 **2단계** 패턴을 따릅니다:

1. **컨텍스트 탐색** — 가벼운 호출로 정확한 코드/명칭 확정
2. **타겟 데이터 조회** — 1단계에서 얻은 코드만 사용

`fiscal_guide({ topic: 'workflow' })` 에 상세 패턴이 안내되어 있어 LLM이 자동으로 따릅니다.

## 신뢰성 기능

- **재시도** — 5xx/네트워크 오류만 최대 2회 재시도 (p-retry)
- **서킷 브레이커** — 실패율 50% 넘으면 30초 차단 (opossum)
- **동시성 제한** — 최대 3개 동시 요청 (p-limit)
- **캐시** — TTL 5분 메모리 LRU
- **중복 요청 방지** — 동일 요청 진행 중이면 같은 Promise 재사용
- **응답 형식** — JSON/XML 자동 감지

## 에러 처리

| 코드 | 의미 | 동작 |
|---|---|---|
| `INFO-000` | 정상 | 데이터 반환 |
| `INFO-200` | 데이터 없음 | 빈 배열 반환 (에러 아님) |
| `ERROR-290` | 인증키 오류 | 즉시 실패 |
| `ERROR-300` | 필수값 누락 | 즉시 실패 (사전 검증) |
| `ERROR-310` | 잘못된 서비스코드 | 즉시 실패 |
| `ERROR-336` | 1회 1,000건 초과 | 즉시 실패 |
| `ERROR-337` | 일별 트래픽 초과 | 즉시 실패 |
| `ERROR-500/600/601` | 서버/DB/SQL 오류 | 자동 재시도 |

## 개발

```bash
npm run build         # TypeScript 컴파일
npm run dev           # tsx로 직접 실행
npm test              # 단위 + 통합 테스트
npm run test:watch    # 테스트 watch 모드
```

### 프로젝트 구조

```
src/
├── catalog.ts        # 146개 API 카탈로그 (정적, 자동 생성)
├── client.ts         # HTTP 클라이언트 (재시도/서킷/캐시)
├── tools/
│   ├── guide.ts      # fiscal_guide
│   ├── search.ts     # fiscal_search
│   ├── query.ts      # fiscal_query
│   └── index.ts
└── index.ts          # MCP 서버 entry (stdio)

tests/
├── unit/             # 단위 테스트 (카탈로그/에러분류)
└── integration/      # 통합 테스트 (실제 API 호출)

_workspace/
├── api_specs.json    # 146개 원본 사양 (수집 결과)
└── gen_catalog.py    # catalog.ts 재생성 스크립트
```

### 카탈로그 재생성

지방재정365가 새 API를 추가하면 카탈로그를 갱신할 수 있습니다:

1. `_workspace/api_specs.json` 갱신 (수동 수집 또는 별도 스크립트)
2. `python _workspace/gen_catalog.py` 실행 → `src/catalog.ts` 재생성
3. `npm run build && npm test` 검증

## 출처

- 데이터: [지방재정365](https://www.lofin365.go.kr) (행정안전부)
- 인증키: [지방재정365 개발자공간](https://lofin.mois.go.kr/portal/user/openApi.do)

## 라이선스

[MIT](LICENSE)
