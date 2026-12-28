import { describe, expect, it } from 'vitest';
import { casarSignatarios, cpfValido, lerAssinaturas, montarDocumento, montarSignatarios, Parametros, PARAMETROS_PADRAO, problemaContrato, problemaPdf, Signatario, statusContrato, statusNaTela, telefoneInternacional, traduzirErro } from './contratoAssinatura';

const agora = new Date('2026-12-28T15:00:00Z');
const s = (x: Partial<Signatario> = {}): Signatario => ({ nome: 'Ana Silva', email: 'ana@coop.org', telefone: null, cpf: null, acao: 'SIGN', entrega: 'email', verificacao: null, posicoes: [], ...x });
const p = (x: Partial<Parametros> = {}): Parametros => ({ ...PARAMETROS_PADRAO, ...x });
const problema = (sig: Signatario[], par = p()) => problemaContrato({ titulo: 'Contrato', parametros: par, signatarios: sig }, agora);

describe('contrato para assinatura', () => {
  it('valida antes de enviar', () => {
    expect(problema([s()])).toBeNull();
    expect(problema([])).toMatch(/signatário/);
    expect(problema([s({ email: 'ana@' })])).toMatch(/e-mail válido/);
    expect(problema([s({ entrega: 'link', email: null })])).toBeNull();
    expect(problema([s({ entrega: 'whatsapp', telefone: '3333-4444' })])).toMatch(/celular/);
    expect(problema([s({ cpf: '111.111.111-11' })])).toMatch(/CPF/);
    expect(problema([s(), s({ nome: 'Outra Ana', email: 'ANA@coop.org' })])).toMatch(/duas vezes/);
    expect(problema([s(), s({ acao: 'APPROVE' })])).toBeNull();
    expect(problema([s()], p({ prazo: '2026-12-27' }))).toMatch(/prazo/);
    expect(problema([s()], p({ prazo: '2026-12-28' }))).toBeNull();
    expect(problema([s()], p({ prazo: '2026-12-30', avisar_dias_antes: 7 }))).toMatch(/passado/);
    expect(problema([s()], p({ copias: ['x'] }))).toMatch(/"x"/);
    expect(cpfValido('529.982.247-25')).toBe(true);
    expect(telefoneInternacional('(98) 99999-1234')).toBe('+5598999991234');
    expect(problemaPdf({ size: 10, type: 'image/png' })).toMatch(/PDF/);
    expect(problemaPdf({ size: 21 * 1024 * 1024, type: 'application/pdf' })).toMatch(/20 MB/);
  });

  it('monta o documento com os nomes da documentação', () => {
    const d = montarDocumento(' Contrato ', p({ prazo: '2026-12-31', avisar_dias_antes: 2, lembrete: 'WEEKLY', pode_recusar: false, em_ordem: true, pagina_auditoria: false, copias: ['a@b.co'], mensagem: 'Oi' }), false);
    expect(d).toMatchObject({ name: 'Contrato', message: 'Oi', reminder: 'WEEKLY', refusable: true, stop_on_rejected: true, sortable: true, deadline_at: '2027-01-01T02:59:59.999Z', expiration: { days_before: 2, notify_at: '31/12/2026' }, show_audit_page: false, new_signature_style: true, cc: [{ email: 'a@b.co' }] });
    const semRecusa = montarDocumento('C', p({ pode_recusar: false }), false);
    expect(semRecusa).not.toHaveProperty('stop_on_rejected');
    expect(semRecusa).not.toHaveProperty('sandbox');
  });

  it('monta os signatários: um contato por pessoa', () => {
    const l = montarSignatarios([s({ cpf: '529.982.247-25', posicoes: [{ elemento: 'SIGNATURE', pagina: 2, x: 5, y: 90 }, { elemento: 'SQUARE_INITIALS', pagina: 'ALL', x: 80.25, y: 95 }] }), s({ entrega: 'link' }), s({ entrega: 'sms', telefone: '98999991234', verificacao: 'SMS' })]);
    expect(l[0]).toEqual({ email: 'ana@coop.org', action: 'SIGN', configs: { cpf: '52998224725' }, positions: [{ x: '5.0', y: '90.0', z: 2, element: 'SIGNATURE' }, { x: '80.3', y: '95.0', mode: 'ALL', element: 'SQUARE_INITIALS' }] });
    expect(l[1]).toEqual({ name: 'Ana Silva', action: 'SIGN' });
    expect(l[2]).toEqual({ phone: '+5598999991234', delivery_method: 'DELIVERY_METHOD_SMS', action: 'SIGN', security_verifications: [{ type: 'SMS', verify_phone: '+5598999991234' }] });
  });

  it('lê a consulta e o webhook, e ignora o autor sem ação', () => {
    const consulta = lerAssinaturas([{ public_id: 'dono', action: null }, { public_id: 'a1', email: 'Ana@coop.org', action: { name: 'SIGN' }, viewed: { created_at: '2026-12-01T10:00:00.000000Z' }, signed: null, rejected: { created_at: '2026-12-01T11:00:00Z', reason: 'Valor errado' } }]);
    expect(consulta).toHaveLength(1);
    expect(consulta[0]).toMatchObject({ email: 'ana@coop.org', acao: 'SIGN', recusado_em: '2026-12-01T11:00:00.000Z', motivo: 'Valor errado' });
    const aviso = lerAssinaturas([{ public_id: 'a1', action: 'Sign', user: { email: 'ana@coop.org' }, viewed: '2026-12-01T10:00:00.000000Z', signed: '2026-12-01T10:05:00.000000Z', mail: { refused: '2026-12-01 10:00:00', reason: 'caixa cheia' } }])[0];
    expect(aviso).toMatchObject({ assinado_em: '2026-12-01T10:05:00.000Z', falha_entrega: 'caixa cheia', em_analise: false });
    expect(lerAssinaturas([{ public_id: 'x', action: { name: 'SIGN' }, signed_unapproved: { created_at: '2026-12-01T10:05:00Z' } }])[0].em_analise).toBe(true);
  });

  it('liga cada pessoa à sua assinatura mesmo fora de ordem', () => {
    const n = (id: string, x: object) => ({ id, nome: '', email: null, telefone: null, acao: 'SIGN', entrega: 'email', autentique_public_id: null, ...x });
    const d = (public_id: string, x: object) => ({ public_id, nome: null, email: null, telefone: null, acao: 'SIGN', link: null, visualizado_em: null, assinado_em: null, recusado_em: null, motivo: null, em_analise: false, falha_entrega: null, ...x });
    const pares = casarSignatarios([n('1', { email: 'a@a.co' }), n('2', { email: 'a@a.co', acao: 'APPROVE' }), n('3', { nome: 'Beto', entrega: 'link' }), n('4', { telefone: '+5598999991234', entrega: 'sms' })],
      [d('fone', {}), d('beto', { nome: 'Beto' }), d('aprova', { email: 'a@a.co', acao: 'APPROVE' }), d('assina', { email: 'a@a.co' })]);
    expect(Object.fromEntries(pares.map(([k, v]) => [k, v.public_id]))).toEqual({ 1: 'assina', 2: 'aprova', 3: 'beto', 4: 'fone' });
    // Signatário incluído por fora não é confundido com um dos nossos
    expect(casarSignatarios([n('1', { email: 'a@a.co', autentique_public_id: 'velho' })], [d('novo', { email: 'a@a.co' })])).toEqual([]);
  });

  it('calcula a situação do contrato', () => {
    expect(statusContrato(['aguardando', 'aguardando'], null)).toBe('enviado');
    expect(statusContrato(['visualizado', 'aguardando'], null)).toBe('visualizado');
    expect(statusContrato(['assinado', 'aguardando'], null)).toBe('parcial');
    expect(statusContrato(['assinado', 'recusado'], null)).toBe('recusado');
    expect(statusContrato(['assinado', 'aguardando'], '2026-01-01T00:00:00Z', agora)).toBe('expirado');
    expect(statusContrato(['assinado', 'assinado'], '2026-01-01T00:00:00Z', agora)).toBe('assinado');
    expect(statusNaTela({ status: 'enviado', prazo_em: '2026-01-01T00:00:00Z' }, agora)).toBe('expirado');
    expect(statusNaTela({ status: 'cancelado', prazo_em: '2026-01-01T00:00:00Z' }, agora)).toBe('cancelado');
  });

  it('traduz os erros da Autentique', () => {
    expect(traduzirErro(401, { message: 'unauthorized' })).toMatch(/AUTENTIQUE_API_TOKEN/);
    expect(traduzirErro(429, { message: 'Too Many Attempts.' })).toMatch(/minuto/);
    expect(traduzirErro(200, { errors: [{ message: 'validation', extensions: { validation: { 'signers.1.email': ['must_be_a_valid_email_address'] } } }] })).toBe('O e-mail do signatário 2 não é um e-mail válido.');
    expect(traduzirErro(200, { errors: [{ message: 'unavailable_credits' }] })).toMatch(/plano/);
    expect(traduzirErro(200, { errors: [{ message: 'Document not found' }] })).toMatch(/sandbox/);
  });
});
