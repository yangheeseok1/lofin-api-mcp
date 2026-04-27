import { describe, it, expect } from "vitest";
import {
  CATALOG,
  BASE_PARAMS,
  ERROR_CODES,
  getApiSpec,
  searchCatalog,
  listCategories,
} from "../../src/catalog.js";

describe("CATALOG 구조", () => {
  it("146개 API 등록", () => {
    expect(CATALOG).toHaveLength(146);
  });

  it("모든 항목에 필수 필드가 존재", () => {
    for (const c of CATALOG) {
      expect(c.code).toBeTypeOf("string");
      expect(c.code.length).toBeGreaterThanOrEqual(3);
      expect(c.name).toBeTypeOf("string");
      expect(c.endpoint).toMatch(/^https:\/\/www\.lofin365\.go\.kr\/lf\/hub\//);
      expect(c.category).toBeTypeOf("string");
      expect(Array.isArray(c.searchParams)).toBe(true);
      expect(Array.isArray(c.outputCols)).toBe(true);
    }
  });

  it("서비스코드는 모두 고유", () => {
    const codes = CATALOG.map((c) => c.code);
    expect(new Set(codes).size).toBe(codes.length);
  });

  it("pdtaId는 모두 고유", () => {
    const ids = CATALOG.map((c) => c.pdtaId);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("BASE_PARAMS는 4개 (Key, Type, pIndex, pSize)", () => {
    expect(BASE_PARAMS).toHaveLength(4);
    expect(BASE_PARAMS.map((p) => p.name)).toEqual(["Key", "Type", "pIndex", "pSize"]);
    expect(BASE_PARAMS.every((p) => p.required)).toBe(true);
  });

  it("ERROR_CODES는 12개 + INFO-200 메시지 정확", () => {
    expect(ERROR_CODES).toHaveLength(12);
    const info200 = ERROR_CODES.find((e) => e.kind === "INFO" && e.code === "200");
    expect(info200?.message).toContain("데이터가 없습니다");
  });
});

describe("getApiSpec()", () => {
  it("RHJDKD 조회 (사회보장적 수혜금)", () => {
    const spec = getApiSpec("RHJDKD");
    expect(spec).toBeDefined();
    expect(spec?.name).toContain("사회보장적 수혜금");
    expect(spec?.searchParams.map((p) => p.name)).toContain("fyr");
  });

  it("대소문자 무시", () => {
    expect(getApiSpec("rhjdkd")?.code).toBe("RHJDKD");
  });

  it("존재하지 않는 코드는 undefined", () => {
    expect(getApiSpec("ZZZZZZZZZZ")).toBeUndefined();
  });
});

describe("searchCatalog()", () => {
  it("키워드 '재정자립도'로 4건", () => {
    const r = searchCatalog({ q: "재정자립도" });
    const codes = r.map((c) => c.code);
    expect(codes).toContain("FNCST");
    expect(codes).toContain("JFIED");
    expect(codes).toContain("DCFCE");
  });

  it("카테고리 정확 매칭", () => {
    const r = searchCatalog({ category: "지방세" });
    expect(r).toHaveLength(7);
    expect(r.every((c) => c.category === "지방세")).toBe(true);
  });

  it("연도 필터 (2025년 보유)", () => {
    const r = searchCatalog({ year: 2025, limit: 200 });
    expect(r.length).toBeGreaterThan(0);
    for (const c of r) {
      const m = c.years.match(/(\d{4})\s*~\s*(\d{4})/);
      expect(m).toBeTruthy();
      const start = parseInt(m![1], 10);
      const end = parseInt(m![2], 10);
      expect(2025).toBeGreaterThanOrEqual(start);
      expect(2025).toBeLessThanOrEqual(end);
    }
  });

  it("limit 적용", () => {
    expect(searchCatalog({ limit: 5 })).toHaveLength(5);
  });

  it("기본 limit=20", () => {
    expect(searchCatalog({})).toHaveLength(20);
  });

  it("매칭 없음 → 빈 배열", () => {
    expect(searchCatalog({ q: "절대존재하지않는키워드xyzqwe" })).toHaveLength(0);
  });
});

describe("listCategories()", () => {
  it("카테고리 합계 = 146", () => {
    const cats = listCategories();
    const sum = cats.reduce((acc, c) => acc + c.count, 0);
    expect(sum).toBe(146);
  });

  it("개수 내림차순 정렬", () => {
    const cats = listCategories();
    for (let i = 1; i < cats.length; i++) {
      expect(cats[i - 1].count).toBeGreaterThanOrEqual(cats[i].count);
    }
  });
});
