/* =====================================================================
   PULSEDB  -  Database Bootstrap
   PostgreSQL  -  creates the target database before the schema script
   ---------------------------------------------------------------------
   HOW TO RUN
     psql -U postgres -d postgres -f database/create_database.sql
   then
     psql -U postgres -d pulsedb -f database/project.sql

   NOTE: CREATE DATABASE cannot run inside a transaction block, which is
   why the idempotent form below uses the psql \gexec meta-command.
   In pgAdmin 4 simply create the database "pulsedb" from the GUI and
   then open Query Tool > project.sql against it.
   ===================================================================== */

SELECT 'CREATE DATABASE pulsedb'
WHERE NOT EXISTS (SELECT FROM pg_database WHERE datname = 'pulsedb')
\gexec
