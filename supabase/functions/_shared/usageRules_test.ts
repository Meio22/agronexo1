import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { usageStatus } from "./usageRules.ts";
Deno.test("sem limite nunca bloqueia", () => assertEquals(usageStatus(99999, null).blocked, false));
Deno.test("serviço desligado bloqueia", () => assertEquals(usageStatus(0, 100, false).blocked, true));
Deno.test("80% vira alerta", () => assertEquals(usageStatus(80, 100).level, "alerta"));
Deno.test("79% ok", () => assertEquals(usageStatus(79, 100).level, "ok"));
Deno.test("atingir o limite bloqueia", () => assertEquals(usageStatus(100, 100).blocked, true));
Deno.test("próximo uso que estoura bloqueia", () => assertEquals(usageStatus(95, 100, true, 10).blocked, true));
