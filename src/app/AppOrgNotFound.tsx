import { Sprout } from "lucide-react";
import { APEX_DOMAIN } from "@/lib/appUrl";

export default function AppOrgNotFound({ reason }: { reason: "not_found" | "no_slug" }) {
  const title = reason === "no_slug" ? "Cooperativa não informada" : "Cooperativa não encontrada";
  const message =
    reason === "no_slug"
      ? `Acesse o aplicativo pelo endereço da sua cooperativa (ex: ${APEX_DOMAIN}/suacoop/app/login).`
      : "O endereço acessado não corresponde a nenhuma cooperativa ativa. Verifique o link ou entre em contato com sua cooperativa.";

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-primary/10 to-background p-6">
      <div className="max-w-sm w-full text-center space-y-4">
        <div className="mx-auto w-14 h-14 rounded-2xl bg-primary text-primary-foreground flex items-center justify-center">
          <Sprout className="h-7 w-7" />
        </div>
        <h1 className="text-xl font-semibold">{title}</h1>
        <p className="text-sm text-muted-foreground">{message}</p>
      </div>
    </div>
  );
}
