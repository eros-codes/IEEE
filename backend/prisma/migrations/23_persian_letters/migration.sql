-- v31 → v32: Arabic ي / ى / ك (an Arabic keyboard, pasted text) look like Persian ی / ک but are other characters, so a
-- search for «یادگیری» missed «يادگيري». From now on the API stores text with the Persian letters; this converts what
-- is already stored. Every text column of every table, except the logs (they keep what was recorded). Only rows that
-- contain one of the three letters are touched (a unique column where both spellings exist is skipped); ASCII values (hashes, tokens, keys, encrypted data) never do.
DO $$
DECLARE c RECORD;
BEGIN
  FOR c IN
    SELECT table_name, column_name FROM information_schema.columns
     WHERE table_schema = current_schema()
       AND data_type IN ('text', 'character varying')
       AND table_name NOT IN ('_prisma_migrations', 'audit_logs', 'security_events')
       AND table_name IN (SELECT table_name FROM information_schema.tables WHERE table_schema = current_schema() AND table_type = 'BASE TABLE')
  LOOP
    BEGIN
      EXECUTE format('UPDATE %I SET %I = translate(%I, %L, %L) WHERE %I ~ %L', c.table_name, c.column_name, c.column_name, 'يىك', 'ییک', c.column_name, '[يىك]');
    EXCEPTION WHEN unique_violation THEN
      -- both spellings already exist in a unique column (two tags «كتاب» and «کتاب»): left as they are, for an admin to merge
      RAISE NOTICE 'skipped %.%: both spellings exist', c.table_name, c.column_name;
    END;
  END LOOP;
END $$;
