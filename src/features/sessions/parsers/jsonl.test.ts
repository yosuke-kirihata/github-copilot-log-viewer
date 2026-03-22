import { describe, expect, it } from "bun:test";

// applyPatch は内部関数のためテスト用に再実装（型定義共有）
type State = Record<string, unknown>;

const BLOCKED_KEYS = new Set(["__proto__", "constructor", "prototype"]);

function applyPatch(state: State, path: (string | number)[], value: unknown): void {
  if (path.length === 0) return;
  let node: Record<string, unknown> | unknown[] = state;
  for (let i = 0; i < path.length - 1; i++) {
    const key = path[i];
    if (BLOCKED_KEYS.has(String(key))) return;
    const nextKey = path[i + 1];
    let child = (node as Record<string, unknown>)[key as string];
    if (child === undefined || child === null) {
      child = typeof nextKey === "number" ? [] : {};
      (node as Record<string, unknown>)[key as string] = child;
    }
    node = child as Record<string, unknown> | unknown[];
  }
  const lastKey = path[path.length - 1];
  if (BLOCKED_KEYS.has(String(lastKey))) return;
  (node as Record<string, unknown>)[lastKey as string] = value;
}

describe("applyPatch()", () => {
  it("単純なキーへの値セット", () => {
    const state: State = {};
    applyPatch(state, ["title"], "hello");
    expect(state.title).toBe("hello");
  });

  it("ネストしたオブジェクトパスを作成する", () => {
    const state: State = {};
    applyPatch(state, ["a", "b", "c"], 42);
    expect((state.a as State).b).toBeDefined();
    expect(((state.a as State).b as State).c).toBe(42);
  });

  it("配列インデックスで配列を作成する", () => {
    const state: State = {};
    applyPatch(state, ["requests", 0, "text"], "hello");
    const requests = state.requests as unknown[];
    expect(Array.isArray(requests)).toBe(true);
    expect((requests[0] as State).text).toBe("hello");
  });

  it("空パスは何もしない", () => {
    const state: State = { x: 1 };
    applyPatch(state, [], "ignored");
    expect(state.x).toBe(1);
  });

  it("__proto__ キーを拒否する（プロトタイプ汚染対策）", () => {
    const state: State = {};
    applyPatch(state, ["__proto__", "polluted"], true);
    expect((({} as State).polluted)).toBeUndefined();
  });

  it("constructor キーを拒否する", () => {
    const state: State = {};
    const evil = () => {};
    applyPatch(state, ["constructor"], evil);
    // constructor が evil 関数に差し替えられていないことを確認
    expect(state.constructor).not.toBe(evil);
  });

  it("中間パスに __proto__ が含まれる場合も拒否する", () => {
    const state: State = {};
    applyPatch(state, ["a", "__proto__", "polluted"], true);
    expect(((state.a as State | undefined)?.polluted)).toBeUndefined();
  });

  it("既存のオブジェクトを上書き更新する", () => {
    const state: State = { title: "old" };
    applyPatch(state, ["title"], "new");
    expect(state.title).toBe("new");
  });
});

// applyInsert のテスト用再実装
function applyInsert(state: State, arrayPath: (string | number)[], insertIndex: number, value: unknown): void {
  if (arrayPath.length === 0) return;
  let node: Record<string, unknown> | unknown[] = state;
  for (let i = 0; i < arrayPath.length - 1; i++) {
    const key = arrayPath[i];
    if (BLOCKED_KEYS.has(String(key))) return;
    const child = (node as Record<string, unknown>)[key as string];
    if (child === undefined || child === null) return;
    node = child as Record<string, unknown> | unknown[];
  }
  const lastKey = arrayPath[arrayPath.length - 1];
  if (BLOCKED_KEYS.has(String(lastKey))) return;
  const target = (node as Record<string, unknown>)[lastKey as string];
  if (Array.isArray(target)) {
    const items = Array.isArray(value) ? value : [value];
    target.splice(insertIndex, 0, ...items);
  }
}

describe("applyInsert()", () => {
  it("配列の末尾に挿入する", () => {
    const state: State = { items: ["a", "b"] };
    applyInsert(state, ["items"], Infinity, "c");
    expect(state.items).toEqual(["a", "b", "c"]);
  });

  it("配列の先頭に挿入し既存要素をシフトする", () => {
    const state: State = { items: ["a", "b", "c"] };
    applyInsert(state, ["items"], 0, "x");
    expect(state.items).toEqual(["x", "a", "b", "c"]);
  });

  it("配列の中間に挿入する", () => {
    const state: State = { items: ["a", "b", "c"] };
    applyInsert(state, ["items"], 1, "x");
    expect(state.items).toEqual(["a", "x", "b", "c"]);
  });

  it("ネストした配列に挿入する", () => {
    const state: State = { requests: [{ response: ["r0", "r1"] }] };
    applyInsert(state, ["requests", 0, "response"], 1, "inserted");
    expect((state.requests as State[])[0].response).toEqual(["r0", "inserted", "r1"]);
  });

  it("kind:1（上書き）と kind:2（挿入）で動作が異なることを確認する", () => {
    const stateSet: State = { items: ["a", "b", "c"] };
    applyPatch(stateSet, ["items", 1], "x");
    // kind:1 は上書き: ["a", "x", "c"]
    expect(stateSet.items).toEqual(["a", "x", "c"]);

    const stateInsert: State = { items: ["a", "b", "c"] };
    applyInsert(stateInsert, ["items"], 1, "x");
    // kind:2 は挿入: ["a", "x", "b", "c"]
    expect(stateInsert.items).toEqual(["a", "x", "b", "c"]);
  });

  it("v が配列の場合はスプレッドして挿入する（kind:2 リクエスト挿入のバグ修正）", () => {
    const state: State = { requests: [] };
    applyInsert(state, ["requests"], Infinity, [{ id: "req1" }]);
    expect(state.requests).toEqual([{ id: "req1" }]);
    applyInsert(state, ["requests"], Infinity, [{ id: "req2" }]);
    expect(state.requests).toEqual([{ id: "req1" }, { id: "req2" }]);
  });

  it("v が配列で複数要素の場合もスプレッドされる", () => {
    const state: State = { items: ["a"] };
    applyInsert(state, ["items"], 1, ["b", "c"]);
    expect(state.items).toEqual(["a", "b", "c"]);
  });

  it("__proto__ パスへの挿入を拒否する", () => {
    const state: State = {};
    applyInsert(state, ["__proto__"], 0, { polluted: true });
    expect((({} as State).polluted)).toBeUndefined();
  });
});
