import { useAppUpdater } from "@/hooks/useAppUpdater";
import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { AuthProvider } from "@/contexts/AuthContext";
import Verificacao2fa from "@/components/Verificacao2fa";
import { OrganizationProvider } from "@/contexts/OrganizationContext";
import ProtectedRoute from "@/components/ProtectedRoute";
import ProtectedAdminRoute from "@/components/ProtectedAdminRoute";
import Index from "./pages/Index";
import Auth from "./pages/Auth";
import DefinirSenha from "./pages/DefinirSenha";
import Members from "./pages/Members";
import Production from "./pages/Production";
import ReconciliacaoContratos from "./pages/ReconciliacaoContratos";
import Contracts from "./pages/Contracts";
import ContractDetails from "./pages/ContractDetails";
import Marketplace from "./pages/Marketplace";
import Stock from "./pages/Stock";
import Logistics from "./pages/Logistics";
import CashFlow from "./pages/CashFlow";
import Pnae from "./pages/Pnae";
import Stores from "./pages/Stores";
import Settings from "./pages/Settings";
import SystemMonitoring from "./pages/SystemMonitoring";
import MemberAppPage from "./pages/MemberAppPage";
import ResumoProdutores from "./pages/ResumoProdutores";
import ResumoVendas from "./pages/ResumoVendas";
import Automacoes from "./pages/Automacoes";
import ProductionCalendar from "./pages/ProductionCalendar";
import ProductionPlanning from "./pages/ProductionPlanning";

import AdminDashboard from "./pages/AdminDashboard";
import Vendas from "./pages/Vendas";
import NFe from "./pages/NFe";
import PnaeRegistration from "./pages/PnaeRegistration";

import CooperativeDocuments from "./pages/CooperativeDocuments";
import MapaOportunidades from "./pages/MapaOportunidades";
import PnaeDashboard from "./pages/pnae/PnaeDashboard";
import PnaeHomologacao from "./pages/pnae/PnaeHomologacao";
import PnaeEditais from "./pages/pnae/PnaeEditais";
import PnaeOnboarding from "./pages/pnae/PnaeOnboarding";
import PnaeMarketplace from "./pages/pnae/PnaeMarketplace";
import PnaeConfiguracoes from "./pages/pnae/PnaeConfiguracoes";
import PnaePropostas from "./pages/pnae/PnaePropostas";
import PnaeContratos from "./pages/pnae/PnaeContratos";
import PnaeCalendarioProdutivo from "./pages/pnae/PnaeCalendarioProdutivo";
import PnaeTomadaPreco from "./pages/pnae/PnaeTomadaPreco";
import PnaeAuth from "./pages/pnae/PnaeAuth";
import PnaePrefeituras from "./pages/pnae/PnaePrefeituras";
import PnaeTermosCompromisso from "./pages/pnae/PnaeTermosCompromisso";
import PnaeMetas from "./pages/pnae/PnaeMetas";
import PnaeMatriculas from "./pages/pnae/PnaeMatriculas";
import PnaeCooperativasView from "./pages/pnae/PnaeCooperativasView";
import PnaeGeo from "./pages/pnae/PnaeGeo";
import PnaeListaProdutos from "./pages/pnae/PnaeListaProdutos";
import PnaePontosEntrega from "./pages/pnae/PnaePontosEntrega";
import PnaeUsuarios from "./pages/pnae/PnaeUsuarios";
import PnaeExecucao from "./pages/pnae/PnaeExecucao";
import PnaePontoAcesso from "./pages/pnae/PnaePontoAcesso";
import ProtectedPnaeRoute from "./components/ProtectedPnaeRoute";
import { PnaeAuthProvider } from "./contexts/PnaeAuthContext";
import CatalogoPublico from "./pages/CatalogoPublico";
import CatalogoLegacyRedirect from "./pages/CatalogoLegacyRedirect";
import NotFound from "./pages/NotFound";
import { SystemManagerAuthProvider } from "./contexts/SystemManagerAuthContext";
import ProtectedGestorRoute from "./components/gestor/ProtectedGestorRoute";
import GestorLogin from "./pages/gestor/GestorLogin";
import GestorCooperativas from "./pages/gestor/GestorCooperativas";
import GestorUsuariosMaster from "./pages/gestor/GestorUsuariosMaster";
import GestorGestores from "./pages/gestor/GestorGestores";
import GestorMonitoramento from "./pages/gestor/GestorMonitoramento";
import GestorUsoApis from "./pages/gestor/GestorUsoApis";
import GestorOrganizacao from "./pages/gestor/GestorOrganizacao";
import GestorTreinamentos from "./pages/gestor/GestorTreinamentos";
import GestorPlanos from "./pages/gestor/GestorPlanos";
import GestorFinanceiro from "./pages/gestor/GestorFinanceiro";
import GestorContratos from "./pages/gestor/GestorContratos";
import { MemberAppAuthProvider } from "./contexts/MemberAppAuthContext";
import { AppOrgProvider, useAppOrg } from "./contexts/AppOrgContext";
import { useDynamicManifest } from "@/hooks/useDynamicManifest";
import OrganizationResolver from "./components/app/OrganizationResolver";
import { ClientPortalProvider } from "./contexts/ClientPortalContext";
import ClientPortalLayout from "./components/client/ClientPortalLayout";
import ProtectedClientRoute from "./components/client/ProtectedClientRoute";
import ClientLogin from "./pages/client/ClientLogin";
import ClientStock from './pages/client/ClientStock';
import ClientMenu from './pages/client/ClientMenu';
import ClientAssistant from './pages/client/ClientAssistant';
import ClientNotifications from './pages/client/ClientNotifications';
import ClientDashboard from "./pages/client/ClientDashboard";
import ClientContractPage from "./pages/client/ClientContractPage";
import ClientNewRequest from "./pages/client/ClientNewRequest";
import ClientRequestsPage from "./pages/client/ClientRequests";

import ProtectedMemberAppRoute from "./components/app/ProtectedMemberAppRoute";
import AppLogin from "./pages/app/AppLogin";
import AppHome from "./pages/app/AppHome";
import AppProducoes from "./pages/app/AppProducoes";
import AppProducaoForm from "./pages/app/AppProducaoForm";
import AppContratos from "./pages/app/AppContratos";
import AppPlanejamento from "./pages/app/AppPlanejamento";
import AppCarteirinha from "./pages/app/AppCarteirinha";
import AppDocumentos from "./pages/app/AppDocumentos";
import AppPerfil from "./pages/app/AppPerfil";
import AppComprasColetivas from "./pages/app/AppComprasColetivas";
import AppNotificacoes from "./pages/app/AppNotificacoes";
import AppCotaParte from "./pages/app/AppCotaParte";
import AppFluxoCaixa from "./pages/app/AppFluxoCaixa";
import AppCadastro from "./pages/app/AppCadastro";
import Notifications from "./pages/Notifications";
import PurchaseCampaigns from "./pages/PurchaseCampaigns";

const AppManifest = ({ kind }: { kind: 'cliente' | 'cooperado' }) => {
  const { org } = useAppOrg();
  useDynamicManifest(org, kind);
  return null;
};

const MemberAppShell = ({ children }: { children: React.ReactNode }) => (
  <AppOrgProvider>
    <AppManifest kind="cooperado" />
    <MemberAppAuthProvider>{children}</MemberAppAuthProvider>
  </AppOrgProvider>
);

const ProtectedAppPage = ({ children }: { children: React.ReactNode }) => (
  <MemberAppShell>
    <OrganizationResolver>
      <ProtectedMemberAppRoute>{children}</ProtectedMemberAppRoute>
    </OrganizationResolver>
  </MemberAppShell>
);

const ClientShell = ({ children }: { children: React.ReactNode }) => (
  <AppOrgProvider>
    <AppManifest kind="cliente" />
    <ClientPortalProvider>
      <OrganizationResolver>{children}</OrganizationResolver>
    </ClientPortalProvider>
  </AppOrgProvider>
);

const ProtectedClientPage = ({ children }: { children: React.ReactNode }) => (
  <ClientShell>
    <ProtectedClientRoute>
      <ClientPortalLayout>{children}</ClientPortalLayout>
    </ProtectedClientRoute>
  </ClientShell>
);


const queryClient = new QueryClient();

const AppUpdater = () => {
  useAppUpdater();
  return null;
};

const App = () => (
  <QueryClientProvider client={queryClient}>
    <AuthProvider>
      <OrganizationProvider>
        <TooltipProvider>
          <AppUpdater />
          <Toaster />
          <Sonner />
          <BrowserRouter>
            <Verificacao2fa>
            <Routes>
              <Route path="/auth" element={<PnaeAuthProvider><Auth /></PnaeAuthProvider>} />
              <Route path="/definir-senha" element={<DefinirSenha />} />
              <Route
                path="/"
                element={
                  <ProtectedRoute>
                    <Index />
                  </ProtectedRoute>
              }
            />
            <Route
              path="/members"
              element={
                <ProtectedRoute>
                  <Members />
                </ProtectedRoute>
              }
            />
            <Route
              path="/production"
              element={
                <ProtectedRoute>
                  <Production />
                </ProtectedRoute>
              }
            />
            <Route
              path="/production/reconciliacao"
              element={
                <ProtectedRoute>
                  <ReconciliacaoContratos />
                </ProtectedRoute>
              }
            />
            <Route
              path="/production-calendar"
              element={
                <ProtectedRoute>
                  <ProductionCalendar />
                </ProtectedRoute>
              }
            />
            <Route
              path="/production-planning"
              element={
                <ProtectedRoute>
                  <ProductionPlanning />
                </ProtectedRoute>
              }
            />

            <Route
              path="/contracts"
              element={
                <ProtectedRoute>
                  <Contracts />
                </ProtectedRoute>
              }
            />
            <Route
              path="/contracts/:id"
              element={
                <ProtectedRoute>
                  <ContractDetails />
                </ProtectedRoute>
              }
            />
            <Route
              path="/marketplace"
              element={
                <ProtectedRoute>
                  <Marketplace />
                </ProtectedRoute>
              }
            />
            <Route path="/pnae-cooperativa" element={<ProtectedRoute><Pnae /></ProtectedRoute>} />
            <Route path="/mapa-oportunidades" element={<ProtectedRoute><MapaOportunidades /></ProtectedRoute>} />
            <Route path="/pnae-guidelines" element={<Navigate to="/pnae-cooperativa?tab=diretrizes" replace />} />
            <Route path="/delivery-points" element={<Navigate to="/logistics" replace />} />
            <Route path="/delivery-routes" element={<Navigate to="/logistics" replace />} />
            <Route path="/drivers" element={<Navigate to="/logistics" replace />} />
            <Route path="/vehicles" element={<Navigate to="/logistics" replace />} />
            <Route path="/delivery-routes-out" element={<Navigate to="/logistics" replace />} />
            <Route
              path="/logistics"
              element={
                <ProtectedRoute>
                  <Logistics />
                </ProtectedRoute>
              }
            />
            <Route
              path="/stock"
              element={
                <ProtectedRoute>
                  <Stock />
                </ProtectedRoute>
              }
            />
            <Route
              path="/cashflow"
              element={
                <ProtectedRoute>
                  <CashFlow />
                </ProtectedRoute>
              }
            />
            <Route
              path="/stores"
              element={
                <ProtectedRoute>
                  <Stores />
                </ProtectedRoute>
              }
            />
            <Route
              path="/app-cooperado"
              element={
                <ProtectedRoute>
                  <MemberAppPage />
                </ProtectedRoute>
              }
            />
            <Route path="/app-cooperado/monitoramento" element={<Navigate to="/app-cooperado" replace />} />
            <Route
              path="/monitoring"
              element={
                <ProtectedRoute>
                  <SystemMonitoring />
                </ProtectedRoute>
              }
            />
            <Route
              path="/settings"
              element={
                <ProtectedRoute>
                  <Settings />
                </ProtectedRoute>
              }
            />
            <Route path="/whatsapp" element={<Navigate to="/settings?tab=automacao" replace />} />
            <Route
              path="/vendas"
              element={
                <ProtectedRoute>
                  <Vendas />
                </ProtectedRoute>
              }
            />
            <Route path="/radar-pnae" element={<Navigate to="/pnae-cooperativa?tab=radar" replace />} />
            <Route
              path="/nfe"
              element={
                <ProtectedRoute>
                  <NFe />
                </ProtectedRoute>
              }
            />
            <Route
              path="/compras-coletivas"

              element={
                <ProtectedRoute>
                  <PurchaseCampaigns />
                </ProtectedRoute>
              }
            />
            <Route path="/resumo-produtores" element={<ProtectedRoute><ResumoProdutores /></ProtectedRoute>} />
            <Route path="/resumo-vendas" element={<ProtectedRoute><ResumoVendas /></ProtectedRoute>} />
            <Route path="/automacoes" element={<ProtectedRoute><Automacoes /></ProtectedRoute>} />
            <Route
              path="/notifications"
              element={
                <ProtectedRoute>
                  <Notifications />
                </ProtectedRoute>
              }
            />
            <Route
              path="/pnae-registration"
              element={
                <ProtectedRoute>
                  <PnaeRegistration />
                </ProtectedRoute>
              }
            />
            <Route
              path="/documentos-cooperativa"
              element={
                <ProtectedRoute>
                  <CooperativeDocuments />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin"
              element={
                <ProtectedAdminRoute>
                  <AdminDashboard />
                </ProtectedAdminRoute>
              }
            />
            <Route path="/pnae/auth" element={<Navigate to="/auth" replace />} />
            <Route path="/pnae" element={<PnaeAuthProvider><ProtectedPnaeRoute><PnaeDashboard /></ProtectedPnaeRoute></PnaeAuthProvider>} />
            <Route path="/pnae/homologacao" element={<PnaeAuthProvider><ProtectedPnaeRoute><PnaeHomologacao /></ProtectedPnaeRoute></PnaeAuthProvider>} />
            <Route path="/pnae/editais" element={<PnaeAuthProvider><ProtectedPnaeRoute><PnaeEditais /></ProtectedPnaeRoute></PnaeAuthProvider>} />
            <Route path="/pnae/onboarding" element={<PnaeAuthProvider><ProtectedPnaeRoute><PnaeOnboarding /></ProtectedPnaeRoute></PnaeAuthProvider>} />
            <Route path="/pnae/marketplace" element={<PnaeAuthProvider><ProtectedPnaeRoute><PnaeMarketplace /></ProtectedPnaeRoute></PnaeAuthProvider>} />
            <Route path="/pnae/configuracoes" element={<PnaeAuthProvider><ProtectedPnaeRoute><PnaeConfiguracoes /></ProtectedPnaeRoute></PnaeAuthProvider>} />
            <Route path="/pnae/propostas" element={<PnaeAuthProvider><ProtectedPnaeRoute><PnaePropostas /></ProtectedPnaeRoute></PnaeAuthProvider>} />
            <Route path="/pnae/contratos" element={<PnaeAuthProvider><ProtectedPnaeRoute><PnaeContratos /></ProtectedPnaeRoute></PnaeAuthProvider>} />
            <Route path="/pnae/calendario-produtivo" element={<PnaeAuthProvider><ProtectedPnaeRoute><PnaeCalendarioProdutivo /></ProtectedPnaeRoute></PnaeAuthProvider>} />
            <Route path="/pnae/tomada-preco" element={<PnaeAuthProvider><ProtectedPnaeRoute><PnaeTomadaPreco /></ProtectedPnaeRoute></PnaeAuthProvider>} />
            <Route path="/pnae/prefeituras" element={<PnaeAuthProvider><ProtectedPnaeRoute><PnaePrefeituras /></ProtectedPnaeRoute></PnaeAuthProvider>} />
            <Route path="/pnae/termos-compromisso" element={<PnaeAuthProvider><ProtectedPnaeRoute><PnaeTermosCompromisso /></ProtectedPnaeRoute></PnaeAuthProvider>} />
            <Route path="/pnae/metas" element={<PnaeAuthProvider><ProtectedPnaeRoute><PnaeMetas /></ProtectedPnaeRoute></PnaeAuthProvider>} />
            <Route path="/pnae/matriculas" element={<PnaeAuthProvider><ProtectedPnaeRoute><PnaeMatriculas /></ProtectedPnaeRoute></PnaeAuthProvider>} />
            <Route path="/pnae/cooperativas" element={<PnaeAuthProvider><ProtectedPnaeRoute><PnaeCooperativasView /></ProtectedPnaeRoute></PnaeAuthProvider>} />
            <Route path="/pnae/lista-produtos" element={<PnaeAuthProvider><ProtectedPnaeRoute><PnaeListaProdutos /></ProtectedPnaeRoute></PnaeAuthProvider>} />
            <Route path="/pnae/geo" element={<PnaeAuthProvider><ProtectedPnaeRoute><PnaeGeo /></ProtectedPnaeRoute></PnaeAuthProvider>} />
            <Route path="/pnae/pontos-entrega" element={<PnaeAuthProvider><ProtectedPnaeRoute><PnaePontosEntrega /></ProtectedPnaeRoute></PnaeAuthProvider>} />
            <Route path="/pnae/execucao" element={<PnaeAuthProvider><ProtectedPnaeRoute><PnaeExecucao /></ProtectedPnaeRoute></PnaeAuthProvider>} />
            <Route path="/pnae/usuarios" element={<PnaeAuthProvider><ProtectedPnaeRoute><PnaeUsuarios /></ProtectedPnaeRoute></PnaeAuthProvider>} />
            <Route path="/pnae/ponto-acesso" element={<PnaePontoAcesso />} />
            <Route path="/catalogo/:organizationId" element={<CatalogoLegacyRedirect />} />
            <Route path="/:orgSlug/catalogo" element={<CatalogoPublico />} />
            <Route path="/gestor/login" element={<SystemManagerAuthProvider><GestorLogin /></SystemManagerAuthProvider>} />
            <Route path="/gestor" element={<Navigate to="/gestor/monitoramento" replace />} />
            <Route path="/gestor/monitoramento" element={<SystemManagerAuthProvider><ProtectedGestorRoute><GestorMonitoramento /></ProtectedGestorRoute></SystemManagerAuthProvider>} />
            <Route path="/gestor/cooperativas" element={<SystemManagerAuthProvider><ProtectedGestorRoute><GestorCooperativas /></ProtectedGestorRoute></SystemManagerAuthProvider>} />
            <Route path="/gestor/organizacoes/:id" element={<SystemManagerAuthProvider><ProtectedGestorRoute><GestorOrganizacao /></ProtectedGestorRoute></SystemManagerAuthProvider>} />
            <Route path="/gestor/treinamentos" element={<SystemManagerAuthProvider><ProtectedGestorRoute><GestorTreinamentos /></ProtectedGestorRoute></SystemManagerAuthProvider>} />
            <Route path="/gestor/uso-apis" element={<SystemManagerAuthProvider><ProtectedGestorRoute><GestorUsoApis /></ProtectedGestorRoute></SystemManagerAuthProvider>} />
            <Route path="/gestor/usuarios-master" element={<SystemManagerAuthProvider><ProtectedGestorRoute><GestorUsuariosMaster /></ProtectedGestorRoute></SystemManagerAuthProvider>} />
            <Route path="/gestor/gestores" element={<SystemManagerAuthProvider><ProtectedGestorRoute><GestorGestores /></ProtectedGestorRoute></SystemManagerAuthProvider>} />
            <Route path="/gestor/planos" element={<SystemManagerAuthProvider><ProtectedGestorRoute><GestorPlanos /></ProtectedGestorRoute></SystemManagerAuthProvider>} />
            <Route path="/gestor/financeiro" element={<SystemManagerAuthProvider><ProtectedGestorRoute><GestorFinanceiro /></ProtectedGestorRoute></SystemManagerAuthProvider>} />
            <Route path="/gestor/contratos" element={<SystemManagerAuthProvider><ProtectedGestorRoute><GestorContratos /></ProtectedGestorRoute></SystemManagerAuthProvider>} />
              {/* Member App — slug is the first path segment: /<slug>/app/* */}
              <Route path="/:orgSlug/app/login" element={<MemberAppShell><OrganizationResolver><AppLogin /></OrganizationResolver></MemberAppShell>} />
              <Route path="/:orgSlug/app" element={<ProtectedAppPage><AppHome /></ProtectedAppPage>} />
              <Route path="/:orgSlug/app/producoes" element={<ProtectedAppPage><AppProducoes /></ProtectedAppPage>} />
              <Route path="/:orgSlug/app/producoes/nova" element={<ProtectedAppPage><AppProducaoForm /></ProtectedAppPage>} />
              <Route path="/:orgSlug/app/producoes/:id/editar" element={<ProtectedAppPage><AppProducaoForm /></ProtectedAppPage>} />
              <Route path="/:orgSlug/app/contratos" element={<ProtectedAppPage><AppContratos /></ProtectedAppPage>} />
              <Route path="/:orgSlug/app/planejamento" element={<ProtectedAppPage><AppPlanejamento /></ProtectedAppPage>} />
              <Route path="/:orgSlug/app/carteirinha" element={<ProtectedAppPage><AppCarteirinha /></ProtectedAppPage>} />
              <Route path="/:orgSlug/app/documentos" element={<ProtectedAppPage><AppDocumentos /></ProtectedAppPage>} />
              <Route path="/:orgSlug/app/cadastro" element={<ProtectedAppPage><AppCadastro /></ProtectedAppPage>} />
              <Route path="/:orgSlug/app/perfil" element={<ProtectedAppPage><AppPerfil /></ProtectedAppPage>} />
              <Route path="/:orgSlug/app/compras" element={<ProtectedAppPage><AppComprasColetivas /></ProtectedAppPage>} />
              <Route path="/:orgSlug/app/notificacoes" element={<ProtectedAppPage><AppNotificacoes /></ProtectedAppPage>} />
              <Route path="/:orgSlug/app/cota-parte" element={<ProtectedAppPage><AppCotaParte /></ProtectedAppPage>} />
              <Route path="/:orgSlug/app/fluxo-caixa" element={<ProtectedAppPage><AppFluxoCaixa /></ProtectedAppPage>} />
              {/* Portal do Cliente PNAE/PAA — /<slug>/cliente/* */}
              <Route path="/:orgSlug/cliente/login" element={<ClientShell><ClientLogin /></ClientShell>} />
              <Route path="/:orgSlug/cliente" element={<ProtectedClientPage><ClientDashboard /></ProtectedClientPage>} />
              <Route path="/:orgSlug/cliente/contrato" element={<ProtectedClientPage><ClientContractPage /></ProtectedClientPage>} />
              <Route path="/:orgSlug/cliente/solicitar" element={<ProtectedClientPage><ClientNewRequest /></ProtectedClientPage>} />
              <Route path="/:orgSlug/cliente/pedidos" element={<ProtectedClientPage><ClientRequestsPage /></ProtectedClientPage>} />

              <Route path="/:orgSlug/cliente/estoque" element={<ProtectedClientPage><ClientStock /></ProtectedClientPage>} />
              <Route path="/:orgSlug/cliente/cardapio" element={<ProtectedClientPage><ClientMenu /></ProtectedClientPage>} />
              <Route path="/:orgSlug/cliente/assistente" element={<ProtectedClientPage><ClientAssistant /></ProtectedClientPage>} />
              <Route path="/:orgSlug/cliente/avisos" element={<ProtectedClientPage><ClientNotifications /></ProtectedClientPage>} />

              {/* Legacy /app/* without slug → friendly error */}
              <Route path="/app/*" element={<MemberAppShell><OrganizationResolver><></></OrganizationResolver></MemberAppShell>} />
              <Route path="*" element={<NotFound />} />
            </Routes>
            </Verificacao2fa>
          </BrowserRouter>
        </TooltipProvider>
      </OrganizationProvider>
    </AuthProvider>
  </QueryClientProvider>
);

export default App;
