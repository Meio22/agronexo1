import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { Loader2, MailCheck } from 'lucide-react';
import { REGEXP_ONLY_DIGITS } from 'input-otp';
import { toast } from 'sonner';
import { BrandLogo } from '@/components/BrandLogo';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { InputOTP, InputOTPGroup, InputOTPSlot } from '@/components/ui/input-otp';
import { useAuth } from '@/contexts/AuthContext';
import { chamar2fa } from '@/lib/doisFatores';
import { mascararEmail, VALIDADE_MIN } from '@/lib/otp';

// Hub PNAE e App do Cooperado têm login próprio, separado da conta do Agronexo
const LOGIN_PROPRIO = /^\/(pnae(\/|$)|[^/]+\/app(\/|$))/;

const Moldura = ({ children }: { children: React.ReactNode }) => (
  <div className="flex min-h-screen flex-col items-center justify-center gap-6 bg-background px-4 py-10">
    <BrandLogo className="w-52" />
    <Card className="w-full max-w-md"><CardContent className="pt-6">{children}</CardContent></Card>
  </div>
);

/** Segura o sistema inteiro entre a senha e o código. O servidor também recusa as chamadas enquanto o código não é confirmado. */
const Verificacao2fa = ({ children }: { children: React.ReactNode }) => {
  const { etapa2fa, loading, reverificar2fa, signOut } = useAuth();
  const { pathname } = useLocation();
  const [tentando, setTentando] = useState(false);
  // Página aberta já com sessão: espera a resposta antes de montar a tela, para ela não carregar dados à toa
  const respondeu = useRef(false);
  if (!loading) respondeu.current = true;

  if (LOGIN_PROPRIO.test(pathname)) return <>{children}</>;
  if (etapa2fa === 'pendente') return <TelaCodigo />;
  if (etapa2fa === 'erro') return (
    <Moldura>
      <div role="alert" className="space-y-4 text-center">
        <h1 className="text-xl font-bold">Não foi possível verificar seu acesso</h1>
        <p className="text-sm text-muted-foreground">Confira sua internet e tente de novo.</p>
        <div className="flex justify-center gap-2">
          <Button disabled={tentando} onClick={async () => { setTentando(true); await reverificar2fa(); setTentando(false); }}>{tentando ? 'Verificando...' : 'Tentar de novo'}</Button>
          <Button variant="outline" onClick={() => signOut()}>Sair</Button>
        </div>
      </div>
    </Moldura>
  );
  // O link de convite precisa ser lido assim que a página abre
  if (!respondeu.current && pathname !== '/definir-senha') return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-background">
      <Loader2 className="h-10 w-10 animate-spin text-primary" /><p className="mt-4 text-muted-foreground">Verificando acesso...</p>
    </div>
  );
  return <>{children}</>;
};

const TelaCodigo = () => {
  const { situacao, emailDaConta, reverificar2fa, signOut } = useAuth();
  const [codigo, setCodigo] = useState('');
  const [erro, setErro] = useState('');
  const [enviado, setEnviado] = useState(!!situacao?.codigo_valido);
  const [enviando, setEnviando] = useState(false);
  const [conferindo, setConferindo] = useState(false);
  // Hora em que o reenvio libera: continua certa mesmo com a aba em segundo plano
  const [libera, setLibera] = useState(() => Date.now() + (situacao?.reenvio_em ?? 0) * 1000);
  const [agora, setAgora] = useState(Date.now());
  const campo = useRef<HTMLInputElement>(null);
  const comecou = useRef(false);
  const espera = Math.max(0, Math.ceil((libera - agora) / 1000));

  useEffect(() => { const t = setInterval(() => setAgora(Date.now()), 1000); return () => clearInterval(t); }, []);

  const enviar = useCallback(async (manual: boolean) => {
    setEnviando(true); setErro(''); setCodigo('');
    const r = await chamar2fa({ action: 'send' });
    setEnviando(false); setAgora(Date.now());
    if (r.retryAfter) setLibera(Date.now() + r.retryAfter * 1000);
    if (r.error) { setErro(r.error); return; }
    setEnviado(true);
    setLibera(Date.now() + (r.cooldownSeconds ?? 60) * 1000);
    if (manual) toast.success('Enviamos um novo código. O anterior não vale mais.');
    campo.current?.focus();
  }, []);

  // Só envia sozinho se não houver um código ainda valendo: recarregar a página não cancela o que já chegou
  useEffect(() => {
    if (comecou.current) return;
    comecou.current = true;
    if (!situacao?.codigo_valido && !situacao?.reenvio_em) enviar(false);
  }, [situacao, enviar]);

  // Código confirmado em outra aba libera esta também
  useEffect(() => {
    const f = () => { if (document.visibilityState === 'visible') reverificar2fa(); };
    document.addEventListener('visibilitychange', f);
    return () => document.removeEventListener('visibilitychange', f);
  }, [reverificar2fa]);

  const conferir = async (c: string) => {
    if (c.length !== 6 || conferindo) return;
    setConferindo(true); setErro('');
    const r = await chamar2fa({ action: 'verify', code: c });
    if (r.success) { await reverificar2fa(); setConferindo(false); return; }
    setConferindo(false); setCodigo('');
    setErro(r.error || 'Código incorreto.');
    if (r.novoCodigo) setEnviado(false);
    setTimeout(() => campo.current?.focus(), 0);
  };

  return (
    <Moldura>
      <form className="space-y-5 text-center" noValidate onSubmit={(e) => { e.preventDefault(); conferir(codigo); }}>
        <MailCheck className="mx-auto h-9 w-9 text-primary" aria-hidden />
        <div>
          <h1 className="text-2xl font-bold">Confirme seu acesso</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            {enviando && !enviado ? 'Enviando o código para ' : enviado ? 'Digite o código de 6 números que enviamos para ' : 'O código de acesso vai para '}
            <b className="break-all text-foreground">{mascararEmail(emailDaConta || '')}</b>.
            {enviado && ` Ele vale por ${VALIDADE_MIN} minutos.`}
          </p>
        </div>
        <InputOTP ref={campo} maxLength={6} pattern={REGEXP_ONLY_DIGITS} value={codigo} autoFocus autoComplete="one-time-code" inputMode="numeric"
          aria-label="Código de 6 números" aria-invalid={!!erro} disabled={conferindo || !enviado}
          onChange={(v) => { setCodigo(v); if (v) setErro(''); }} onComplete={conferir} containerClassName="justify-center">
          <InputOTPGroup>
            {[0, 1, 2, 3, 4, 5].map((i) => <InputOTPSlot key={i} index={i} className="h-14 w-11 bg-card text-2xl font-bold sm:w-12" />)}
          </InputOTPGroup>
        </InputOTP>
        {erro && <p role="alert" className="text-sm text-destructive">{erro}</p>}
        <Button type="submit" className="w-full" disabled={codigo.length !== 6 || conferindo}>
          {conferindo && <Loader2 className="h-4 w-4 animate-spin" />}{conferindo ? 'Conferindo...' : 'Confirmar'}
        </Button>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Button type="button" variant="ghost" size="sm" onClick={() => signOut()}>Usar outra conta</Button>
          <Button type="button" variant="outline" size="sm" disabled={espera > 0 || enviando || conferindo} onClick={() => enviar(true)}>
            {enviando ? 'Enviando...' : espera > 90 ? `Novo código em ${Math.ceil(espera / 60)} min` : espera > 0 ? `Reenviar em ${espera}s` : enviado ? 'Reenviar código' : 'Enviar novo código'}
          </Button>
        </div>
        {enviado && <p className="text-xs text-muted-foreground">Não chegou? Veja também a caixa de spam.</p>}
      </form>
    </Moldura>
  );
};

export default Verificacao2fa;
