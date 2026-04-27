import { describe, it, expect } from "vitest";
import { fiscalQuery, FiscalApiError, clearCache } from "../../src/client.js";

const HAS_KEY = !!process.env.LOFIN_API_KEY && process.env.LOFIN_API_KEY !== "your_api_key_here";

const desc = HAS_KEY ? describe : describe.skip;

desc("통합 테스트 — 실제 API 호출 (LOFIN_API_KEY 필요)", () => {
  // 카테고리별 대표 API
  const targets = [
    { code: "RHJDKD", category: "주요예산집행결과", name: "사회보장적 수혜금 집행현황" },
    { code: "JFIED", category: "재정여건(예산)", name: "재정자립도[최종]" },
    { code: "FNCST", category: "재정여건(결산)", name: "재정자립도[결산]" },
  ];

  for (const t of targets) {
    it(`${t.code} (${t.name}) — fyr=2024로 호출 시 정상 응답`, async () => {
      clearCache();
      const result = await fiscalQuery({
        code: t.code,
        params: { fyr: 2024 },
        pSize: 5,
      });
      expect(result.code).toBe(t.code);
      expect(result.resultCode).toBe("INFO-000");
      expect(result.totalCount).toBeGreaterThan(0);
      expect(result.rows.length).toBeGreaterThan(0);
      expect(result.rows[0]).toHaveProperty("fyr");
    }, 15000);
  }

  it("INFO-200 (데이터 없음) → 에러 아닌 빈 배열", async () => {
    clearCache();
    // 존재하지 않는 미래 연도로 호출 → 데이터 없음
    const result = await fiscalQuery({
      code: "JFIED",
      params: { fyr: 2099 },
      pSize: 5,
    });
    expect(result.resultCode).toBe("INFO-200");
    expect(result.rows).toEqual([]);
    expect(result.totalCount).toBe(0);
  }, 15000);

  it("응답에서 진짜 자치단체코드를 추출해 필터링 동작 확인", async () => {
    clearCache();
    // 1) 자치단체코드 없이 호출
    const all = await fiscalQuery({
      code: "JFIED",
      params: { fyr: 2024 },
      pSize: 10,
    });
    expect(all.rows.length).toBeGreaterThan(0);
    const realCode = String(all.rows[0].laf_cd);
    expect(realCode).toMatch(/^\d+$/);

    // 2) 그 진짜 코드로 다시 호출 → 결과는 그 코드만
    clearCache();
    const filtered = await fiscalQuery({
      code: "JFIED",
      params: { fyr: 2024, laf_cd: realCode },
      pSize: 10,
    });
    expect(filtered.rows.length).toBeGreaterThan(0);
    expect(filtered.rows.every((r) => String(r.laf_cd) === realCode)).toBe(true);
  }, 30000);

  it("잘못된 서비스코드 → FiscalApiError(ERROR-310)", async () => {
    clearCache();
    await expect(
      fiscalQuery({ code: "ZZZZZZZ", params: { fyr: 2024 } }),
    ).rejects.toMatchObject({
      name: "FiscalApiError",
      resultCode: "ERROR-310",
    });
  }, 15000);

  it("캐시 동작 — 같은 호출 두 번이면 두 번째는 즉시 반환", async () => {
    clearCache();
    const t0 = Date.now();
    await fiscalQuery({ code: "JFIED", params: { fyr: 2024 }, pSize: 5 });
    const t1 = Date.now();
    await fiscalQuery({ code: "JFIED", params: { fyr: 2024 }, pSize: 5 });
    const t2 = Date.now();
    const first = t1 - t0;
    const second = t2 - t1;
    // 두 번째는 캐시 히트라 첫 번째보다 훨씬 빨라야 함 (5배 이상)
    expect(second).toBeLessThan(first / 5 + 50);
  }, 15000);
});

describe("API 키 미설정 안내", () => {
  it.runIf(!HAS_KEY)(
    "LOFIN_API_KEY 미설정 — 통합 테스트가 스킵됨 (정상 동작)",
    () => {
      expect(HAS_KEY).toBe(false);
    },
  );
});
