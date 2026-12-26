-- Corrigir user_id do usuário externo caiomd19@yahoo.com.br
UPDATE external_users 
SET user_id = '7033d918-3c2a-4aaf-bc92-302ba7bc807c'
WHERE contract_id = '2f612598-5ae7-4035-81fe-db84043d63bd'
AND user_id = '4d9d5931-eba3-47e3-b632-bd776cd85993';