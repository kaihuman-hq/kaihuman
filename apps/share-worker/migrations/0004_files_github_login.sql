-- The sender's GitHub login as GitHub reported it at upload; '' only for rows from before this column.
ALTER TABLE files ADD COLUMN github_login TEXT NOT NULL DEFAULT '';
