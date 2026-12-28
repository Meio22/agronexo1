import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { ShieldCheck, Sparkles } from 'lucide-react';
import { toast } from 'sonner';
import { useSystemManagerAuth } from '@/contexts/SystemManagerAuthContext';
import { supabase } from '@/integrations/supabase/client';
import { BrandLogo } from '@/components/BrandLogo';

const GestorLogin = () => {
  const { signIn, user, isSystemManager, loading } = useSystemManagerAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [mode, setMode] = useState<'login' | 'onboarding' | 'loading'>('loading');

  useEffect(() => {
    const checkBootstrap = async () => {
      const { data, error } = await supabase.rpc('system_manager_exists');
      if (error) {
        setMode('login');
        return;
      }
      setMode(data ? 'login' : 'onboarding');
    };
    checkBootstrap();
  }, []);

  useEffect(() => {
    if (!loading && user && isSystemManager) {
      navigate('/gestor/monitoramento', { replace: true });
    }
  }, [loading, user, isSystemManager, navigate]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    const { error, pendente } = await signIn(email, password);
    setSubmitting(false);
    if (error) {
      toast.error(error);
      return;
    }
    if (pendente) return;
    toast.success('Bem-vindo, Gestor!');
    navigate('/gestor/monitoramento', { replace: true });
  };

  const handleOnboarding = async (e: React.FormEvent) => {
    e.preventDefault();
    if (password.length < 8) {
      toast.error('A senha deve ter pelo menos 8 caracteres.');
      return;
    }
    if (password !== confirmPassword) {
      toast.error('As senhas não conferem.');
      return;
    }
    setSubmitting(true);
    const { data, error } = await supabase.functions.invoke('bootstrap-system-manager', {
      body: { email, password, name },
    });
    if (error || (data as any)?.error) {
      setSubmitting(false);
      toast.error((data as any)?.error ?? error?.message ?? 'Falha ao criar Gestor.');
      return;
    }
    toast.success('Gestor do Sistema criado! Entrando...');
    const { error: signErr, pendente } = await signIn(email, password);
    setSubmitting(false);
    if (signErr) {
      toast.error(signErr);
      setMode('login');
      return;
    }
    if (pendente) return;
    navigate('/gestor/monitoramento', { replace: true });
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-primary/10 via-background to-muted p-4">
      <Card className="w-full max-w-md">
        <CardHeader className="text-center space-y-3">
          <BrandLogo variant="dark" className="w-48 mx-auto" />
          {mode === 'onboarding' ? (
            <>
              <div className="flex items-center justify-center gap-2 text-primary">
                <Sparkles className="h-5 w-5" />
                <span className="text-xs font-semibold uppercase tracking-wider">Primeira Configuração</span>
              </div>
              <CardTitle>Criar Gestor do Sistema</CardTitle>
              <CardDescription>
                Ainda não há um Gestor cadastrado. Crie a conta inicial para acessar a área administrativa do Agronexo.
              </CardDescription>
            </>
          ) : (
            <>
              <div className="flex items-center justify-center gap-2 text-primary">
                <ShieldCheck className="h-5 w-5" />
                <span className="text-xs font-semibold uppercase tracking-wider">Acesso Restrito</span>
              </div>
              <CardTitle>Gestão do Sistema</CardTitle>
              <CardDescription>Entrada exclusiva para o Gestor do Sistema Agronexo.</CardDescription>
            </>
          )}
        </CardHeader>
        <CardContent>
          {mode === 'loading' && (
            <p className="text-center text-sm text-muted-foreground">Carregando...</p>
          )}

          {mode === 'login' && (
            <form onSubmit={handleLogin} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="email">E-mail</Label>
                <Input id="email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
              </div>
              <div className="space-y-2">
                <Label htmlFor="password">Senha</Label>
                <Input id="password" type="password" required value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" />
              </div>
              <Button type="submit" className="w-full" disabled={submitting}>
                {submitting ? 'Entrando...' : 'Entrar'}
              </Button>
            </form>
          )}

          {mode === 'onboarding' && (
            <form onSubmit={handleOnboarding} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="name">Nome</Label>
                <Input id="name" type="text" required value={name} onChange={(e) => setName(e.target.value)} placeholder="Nome do Gestor" />
              </div>
              <div className="space-y-2">
                <Label htmlFor="email">E-mail</Label>
                <Input id="email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
              </div>
              <div className="space-y-2">
                <Label htmlFor="password">Senha (mín. 8 caracteres)</Label>
                <Input id="password" type="password" required minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" />
              </div>
              <div className="space-y-2">
                <Label htmlFor="confirmPassword">Confirmar Senha</Label>
                <Input id="confirmPassword" type="password" required minLength={8} value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} autoComplete="new-password" />
              </div>
              <Button type="submit" className="w-full" disabled={submitting}>
                {submitting ? 'Criando...' : 'Criar Gestor e Entrar'}
              </Button>
              <p className="text-xs text-muted-foreground text-center">
                Esta tela aparece apenas uma vez, enquanto não houver Gestor cadastrado.
              </p>
            </form>
          )}
        </CardContent>
      </Card>
    </div>
  );
};

export default GestorLogin;
