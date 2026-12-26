CREATE OR REPLACE FUNCTION public.trigger_send_push(p_member_ids uuid[], p_organization_id uuid, p_title text, p_body text, p_type text, p_link text DEFAULT NULL::text, p_data jsonb DEFAULT '{}'::jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
BEGIN
  PERFORM net.http_post(
    url := 'https://atjdbiqogvzyqzfyiezm.supabase.co/functions/v1/send-push',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-internal-secret', '20b02751b02c8faee119b99ebce0a3de2c94dcb9516797e54e5fc1700b524de8'
    ),
    body := jsonb_build_object(
      'system', true,
      'member_ids', p_member_ids,
      'organization_id', p_organization_id,
      'title', p_title,
      'body', p_body,
      'type', p_type,
      'link', p_link,
      'data', p_data
    )
  );
EXCEPTION WHEN OTHERS THEN
  RAISE WARNING 'trigger_send_push falhou: %', SQLERRM;
END;
$function$;