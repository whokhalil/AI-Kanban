create extension if not exists "pgcrypto";

create table if not exists users (
    id uuid primary key default gen_random_uuid(),
    name text not null,
    email text not null unique,
    password_hash text not null,
    avatar_url text,
    created_at timestamptz not null default now()
);

create table if not exists boards (
    id uuid primary key default gen_random_uuid(),
    title text not null,
    description text,
    color text default '#6366f1',
    owner_id uuid not null references users(id) on delete cascade,
    avatar_url text,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);

create table if not exists board_members (
    board_id uuid not null references boards(id) on delete cascade,
    user_id uuid not null references users(id) on delete cascade,
    role text not null default 'member',
    joined_at timestamptz not null default now(),
    primary key (board_id, user_id)
);

create table if not exists columns (
    id uuid primary key default gen_random_uuid(),
    board_id uuid not null references boards(id) on delete cascade,
    title text not null,
    position double precision not null default 1000,
    created_at timestamptz not null default now()
);

create table if not exists tasks (
    id uuid primary key default gen_random_uuid(),
    board_id uuid not null references boards(id) on delete cascade,
    column_id uuid not null references columns(id) on delete cascade,
    title text not null,
    description text,
    priority text not null default 'medium',
    due_date timestamptz,
    assignee_id uuid references users(id) on delete set null,
    position double precision not null default 1000,
    created_by uuid references users(id) on delete set null,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);

create table if not exists activities (
    id uuid primary key default gen_random_uuid(),
    board_id uuid not null references boards(id) on delete cascade,
    user_id uuid references users(id) on delete set null,
    action text not null,
    message text not null,
    metadata jsonb,
    created_at timestamptz not null default now()
);

create index if not exists idx_boards_owner on boards(owner_id);
create index if not exists idx_columns_board on columns(board_id);
create index if not exists idx_tasks_board on tasks(board_id);
create index if not exists idx_tasks_column on tasks(column_id);
create index if not exists idx_tasks_assignee on tasks(assignee_id);
create index if not exists idx_members_user on board_members(user_id);
create index if not exists idx_activities_board on activities(board_id, created_at desc);