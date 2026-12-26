import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import {
  accessKeyNumber,
  conflictingAccessKey,
  duplicityDetails,
  fiscalEnvironment,
  fiscalSequenceMatches,
  isNfeDuplicity,
  mapNotaasStatus,
} from './notaas.ts';

Deno.test('identifica cStat 539 no retorno assíncrono', () => {
  assertEquals(isNfeDuplicity({ cStat: 539, status: 'error' }), true);
  assertEquals(
    isNfeDuplicity({ errorMessage: 'Rejeicao: Duplicidade de NF-e, com diferença na Chave de Acesso' }),
    true,
  );
  assertEquals(isNfeDuplicity({ cStat: 100, status: 'issued' }), false);
});

Deno.test('mapeia retorno assíncrono da Notaas', () => {
  assertEquals(mapNotaasStatus('queued'), 'processando');
  assertEquals(mapNotaasStatus('error'), 'rejeitada');
  assertEquals(mapNotaasStatus('issued'), 'autorizada');
});

Deno.test('extrai número fiscal e ambiente do retorno real da Notaas', () => {
  const generatedKey = '17260842117998000159550010000000021863928934';
  const conflictKey = '17260342117998000159550010000000021598915886';
  const payload = {
    cStat: 539,
    tpAmb: 1,
    serie: 1,
    chaveAcesso: generatedKey,
    xMotivo: `Duplicidade de NF-e [chNFe:${conflictKey}]`,
  };
  assertEquals(accessKeyNumber(generatedKey), 2);
  assertEquals(conflictingAccessKey(payload), conflictKey);
  assertEquals(fiscalEnvironment(payload.tpAmb), 'producao');
  assertEquals(duplicityDetails(payload).numero_conflitante, 2);
  assertEquals(duplicityDetails(payload).numero_gerado, 2);
  assertEquals(duplicityDetails(payload).serie, '1');
});

Deno.test('ignora chave e ambiente inválidos', () => {
  assertEquals(accessKeyNumber('123'), null);
  assertEquals(fiscalEnvironment(3), null);
});

Deno.test('valida a prova da sequência fiscal esperada', () => {
  assertEquals(fiscalSequenceMatches({ nNf: 25, serie: 1 }, 25, '1'), true);
  assertEquals(fiscalSequenceMatches({ nNf: 26, serie: '1' }, 25, '1'), true);
  assertEquals(fiscalSequenceMatches({ nNf: 24, serie: 1 }, 25, '1'), false);
  assertEquals(fiscalSequenceMatches({ nNf: 25, serie: 2 }, 25, '1'), false);
  assertEquals(
    fiscalSequenceMatches({ chaveAcesso: '17260842117998000159550010000000251863928934', serie: 1 }, 25, '1'),
    true,
  );
});