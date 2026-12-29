#!/bin/sh
set -e

if [ "$AUTO_DB_INIT" = "true" ]; then
  echo "AUTO_DB_INIT=true: pushing Prisma schema..."
  i=1
  while [ "$i" -le 5 ]; do
    if pnpm --filter @maktab/db exec prisma db push --skip-generate; then
      echo "Prisma db push succeeded."
      break
    fi
    if [ "$i" -eq 5 ]; then
      echo "Prisma db push failed after 5 attempts."
      exit 1
    fi
    echo "Attempt $i failed, retrying in 3s..."
    i=$((i + 1))
    sleep 3
  done

  if [ "$AUTO_DB_FORCE_SEED" = "true" ]; then
    echo "AUTO_DB_FORCE_SEED=true: running idempotent seed..."
    pnpm --filter @maktab/db seed
  else
    SCHOOL_COUNT=$(node -e '
      const { PrismaClient } = require("./packages/db/node_modules/@prisma/client");
      const p = new PrismaClient();
      p.school.count()
        .then((c) => { console.log(c); })
        .catch((err) => { console.error(err); process.exit(1); })
        .finally(() => p.$disconnect());
    ')
    if [ "$SCHOOL_COUNT" = "0" ]; then
      echo "Empty database detected (0 schools). Running seed..."
      pnpm --filter @maktab/db seed
    else
      echo "Database already seeded, skipping seed."
    fi
  fi
fi

exec node apps/api/dist/main.js
