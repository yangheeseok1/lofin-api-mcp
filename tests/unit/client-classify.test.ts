import { describe, it, expect } from "vitest";
import { classifyResultCode, FiscalApiError } from "../../src/client.js";

describe("classifyResultCode()", () => {
  it("INFO-000 → 정상", () => {
    expect(classifyResultCode("INFO-000")).toEqual({
      ok: true,
      empty: false,
      retryable: false,
    });
  });

  it("INFO-200 → 빈 결과 (에러 아님)", () => {
    expect(classifyResultCode("INFO-200")).toEqual({
      ok: true,
      empty: true,
      retryable: false,
    });
  });

  it("ERROR-500 → 재시도 가능", () => {
    expect(classifyResultCode("ERROR-500")).toEqual({
      ok: false,
      empty: false,
      retryable: true,
    });
  });

  it("ERROR-600/601 → 재시도 가능", () => {
    expect(classifyResultCode("ERROR-600").retryable).toBe(true);
    expect(classifyResultCode("ERROR-601").retryable).toBe(true);
  });

  it("ERROR-290 (인증오류) → 즉시 중단", () => {
    expect(classifyResultCode("ERROR-290")).toEqual({
      ok: false,
      empty: false,
      retryable: false,
    });
  });

  it("ERROR-300 (필수값 누락) → 즉시 중단", () => {
    expect(classifyResultCode("ERROR-300").retryable).toBe(false);
  });

  it("ERROR-310 (잘못된 서비스코드) → 즉시 중단", () => {
    expect(classifyResultCode("ERROR-310").retryable).toBe(false);
  });

  it("ERROR-336/337 (한도 초과) → 즉시 중단", () => {
    expect(classifyResultCode("ERROR-336").retryable).toBe(false);
    expect(classifyResultCode("ERROR-337").retryable).toBe(false);
  });
});

describe("FiscalApiError", () => {
  it("필드 보존", () => {
    const err = new FiscalApiError("ERROR-290", "인증키가 유효하지 않습니다.", false);
    expect(err.resultCode).toBe("ERROR-290");
    expect(err.resultMessage).toContain("유효하지 않습니다");
    expect(err.retryable).toBe(false);
    expect(err.message).toContain("ERROR-290");
    expect(err.name).toBe("FiscalApiError");
  });

  it("instanceof Error", () => {
    const err = new FiscalApiError("ERROR-500", "서버 오류", true);
    expect(err).toBeInstanceOf(Error);
    expect(err).toBeInstanceOf(FiscalApiError);
  });
});
