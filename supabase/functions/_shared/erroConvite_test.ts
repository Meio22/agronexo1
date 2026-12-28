import { assertEquals } from "jsr:@std/assert@1";
import { erroConvite } from "./erroConvite.ts";

Deno.test("erros do convite viram mensagens com o status certo", () => {
  assertEquals(erroConvite({ code: "email_exists", status: 422 }).status, 409);
  assertEquals(erroConvite({ message: "A user with this email address has already been registered" }).status, 409);
  assertEquals(erroConvite({ code: "over_email_send_rate_limit", status: 429 }).status, 429);
  assertEquals(erroConvite({ code: "validation_failed", status: 400 }).status, 400);
  assertEquals(erroConvite({ code: "unexpected_failure", status: 500, message: "Error sending invite email" }).status, 502);
});
