import InstallPWAButton from '@/components/app/InstallPWAButton';
import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { useAuth } from "@/contexts/AuthContext";
import { usePnaeAuth } from "@/contexts/PnaeAuthContext";
import AppVersionBadge from "@/components/AppVersionBadge";
import { Info, Building2, Wheat, Shield, ShoppingCart, LineChart, FileText, Wallet, Mail, Lock, Eye, EyeOff } from "lucide-react";
import { BrandLogo } from "@/components/BrandLogo";
import logoInstitutoMeio from "@/assets/logo-instituto-meio.png";

type LoginMode = "cooperativa" | "prefeitura" | "entidade_gestora";

const Auth = () => {
  const [mode, setMode] = useState<LoginMode>("cooperativa");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  const { signIn, user, loading: authLoading } = useAuth();
  const { pnaeSignIn, pnaeUser, loading: pnaeAuthLoading } = usePnaeAuth();
  const navigate = useNavigate();

  useEffect(() => {
    if (user && !authLoading && mode === "cooperativa") {
      navigate("/", { replace: true });
    }
  }, [user, authLoading, navigate, mode]);

  useEffect(() => {
    if (pnaeUser && !pnaeAuthLoading && (mode === "prefeitura" || mode === "entidade_gestora")) {
      navigate("/pnae", { replace: true });
    }
  }, [pnaeUser, pnaeAuthLoading, navigate, mode]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email || !password) {
      setError("Email e senha são obrigatórios");
      return;
    }
    setLoading(true);
    setError("");

    if (mode === "cooperativa") {
      try {
        const { error } = await signIn(email, password);
        if (error) {
          if (error.message.includes("Invalid login credentials")) {
            setError("Email ou senha incorretos");
          } else if (error.message.includes("Email not confirmed")) {
            setError("Email não confirmado. Verifique sua caixa de entrada.");
          } else if (error.message.includes("Too many requests")) {
            setError("Muitas tentativas. Tente novamente em alguns minutos.");
          } else {
            setError(`Erro no login: ${error.message}`);
          }
        }
      } catch {
        setError("Ocorreu um erro inesperado. Tente novamente.");
      }
    } else {
      const result = await pnaeSignIn(email, password);
      if (result.error) {
        setError(result.error);
      }
    }

    setLoading(false);
  };

  const switchMode = (newMode: LoginMode) => {
    setMode(newMode);
    setError("");
    setEmail("");
    setPassword("");
  };

  if (authLoading || pnaeAuthLoading) {
    return (
      <div className="min-h-screen bg-band flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-cta mx-auto" />
          <p className="mt-4 text-band-muted">Verificando autenticação...</p>
        </div>
      </div>
    );
  }

  const modeConfig = {
    cooperativa: { icon: Wheat, label: "Cooperativa", subtitle: "Gestão interna", title: "Acesso Cooperativa" },
    prefeitura: { icon: Building2, label: "Prefeitura", subtitle: "Hub PNAE", title: "Acesso Prefeitura — Hub PNAE" },
    entidade_gestora: { icon: Shield, label: "Entidade Gestora", subtitle: "Administração PNAE", title: "Acesso Entidade Gestora" },
  };

  const helpText = {
    cooperativa: "Para obter acesso, entre em contato com o administrador da sua cooperativa.",
    prefeitura: "Para obter acesso, entre em contato com a Entidade Gestora do seu município.",
    entidade_gestora: "Acesso restrito à entidade gestora do programa PNAE.",
  };

  return (
    <div className="min-h-screen bg-background flex flex-col lg:flex-row">
      <aside className="relative overflow-hidden bg-band text-band-foreground px-6 py-8 lg:w-[42%] lg:px-12 lg:py-12 flex flex-col">
        <BrandLogo variant="light" showTagline className="mx-auto w-full max-w-[260px] items-center text-center" />
        <div className="hidden lg:block mt-auto mb-auto pt-16 relative z-10 max-w-md">
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-cta">Agricultura familiar</p>
          <h1 className="mt-3 text-4xl font-bold leading-tight">Inteligência que conecta a Agricultura Familiar</h1>
          <ul className="mt-8 space-y-3.5">
            {[
              { icon: Wheat, t: "Produtores", d: "Cadastro, produção e entregas em um só lugar." },
              { icon: ShoppingCart, t: "Vendas", d: "Catálogo, pedidos e prospecção de clientes." },
              { icon: LineChart, t: "Inteligência de mercado", d: "Preços, oportunidades e editais em um painel." },
              { icon: FileText, t: "Emissões de NF", d: "Notas fiscais emitidas direto do sistema." },
              { icon: Wallet, t: "Gestão Financeira", d: "Fluxo de caixa, cotas e prestação de contas." },
            ].map(({ icon: I, t, d }) => (
              <li key={t} className="flex gap-3">
                <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-band-2"><I className="h-4 w-4 text-cta" /></span>
                <div><p className="font-bold">{t}</p><p className="text-sm text-band-muted">{d}</p></div>
              </li>
            ))}
          </ul>
        </div>
        <div className="hidden lg:flex items-center gap-2 relative z-10">
          <span className="text-xs text-band-muted">Uma iniciativa do</span>
          <span className="text-sm font-bold">Instituto Meio</span>
        </div>
        <svg className="pointer-events-none absolute bottom-0 right-0 h-[90px] w-[220px] lg:h-[180px] lg:w-[420px]" viewBox="0 0 340 150" preserveAspectRatio="none" aria-hidden="true">
          <path d="M340 34 C 250 40, 210 120, 120 118 S 30 150, 10 150" fill="none" stroke="hsl(var(--warning))" strokeWidth="3" strokeLinecap="round" />
        </svg>
      </aside>
      <main className="flex-1 flex flex-col px-6 sm:px-10">
        <div className="flex-1 flex items-center justify-center py-10">
          <div className="w-full max-w-[380px]">
            <div className="text-center"><p className="text-xs font-bold uppercase tracking-[0.18em] text-ocre">Entrar</p>
            <h2 className="mt-2 text-3xl font-bold text-foreground">{modeConfig[mode].title}</h2>
            <p className="mt-1 text-sm text-muted-foreground">Use seu e-mail e senha cadastrados</p></div>

            <form onSubmit={handleSubmit} className="mt-8 space-y-5">
              <div className="space-y-1.5">
                <Label htmlFor="email">Email</Label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <Input id="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required
                    placeholder="seu@email.com" disabled={loading} autoComplete="email" className="h-11 pl-10" />
                </div>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="password">Senha</Label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <Input id="password" type={showPassword ? "text" : "password"} value={password} onChange={(e) => setPassword(e.target.value)}
                    required placeholder="Sua senha" minLength={6} disabled={loading} autoComplete="current-password" className="h-11 pl-10 pr-10" />
                  <button type="button" onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? "Ocultar senha" : "Mostrar senha"}
                    className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1.5 text-muted-foreground hover:text-foreground">
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              {error && (
                <Alert variant="destructive">
                  <AlertDescription>{error}</AlertDescription>
                </Alert>
              )}

              <Button type="submit" className="w-full h-11 text-base" disabled={loading || !email || !password}>
                {loading ? (
                  <div className="flex items-center">
                    <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-current mr-2" />
                    Entrando...
                  </div>
                ) : (
                  "Entrar"
                )}
              </Button>
            </form>
<InstallPWAButton variant="banner" className="mt-4" appName="Agronexo Gestão" />

            <p className="mt-5 text-center text-sm text-muted-foreground">
              <Info className="mr-1.5 inline h-4 w-4 -translate-y-px align-middle" />
              {helpText[mode]}
            </p>
          </div>
        </div>
        <footer className="flex items-center justify-between gap-4 border-t border-border py-4">
          <AppVersionBadge />
          <div className="flex items-center gap-2">
            <span className="text-xs text-muted-foreground">Uma iniciativa do</span>
            <img src={logoInstitutoMeio} alt="Instituto Meio" className="h-6 w-auto" />
          </div>
        </footer>
      </main>
    </div>
  );
};

export default Auth;
