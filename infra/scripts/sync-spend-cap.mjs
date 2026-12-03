import { execFileSync } from 'node:child_process';

const API_BASE = 'https://billingbudgets.googleapis.com/v1';

function requireEnv(name) {
  const value = (process.env[name] ?? '').trim();
  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}

function getAccessToken() {
  const token = execFileSync(
    'gcloud',
    ['auth', 'application-default', 'print-access-token'],
    { encoding: 'utf8' }
  ).trim();
  if (!token) {
    throw new Error('Failed to obtain Application Default Credentials access token.');
  }
  return token;
}

async function apiRequest({ method, path, body, token, quotaProject }) {
  const headers = {
    Authorization: `Bearer ${token}`,
    'X-Goog-User-Project': quotaProject,
  };
  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }

  const response = await fetch(`${API_BASE}/${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  const text = await response.text();
  let parsed = null;
  if (text) {
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = text;
    }
  }

  if (!response.ok) {
    const details = typeof parsed === 'string' ? parsed : JSON.stringify(parsed);
    throw new Error(
      `Billing Budgets API ${method} ${path} failed with HTTP ${response.status}: ${details}`
    );
  }

  return parsed;
}

async function findExistingSpendCap({
  billingAccountId,
  projectId,
  projectNumber,
  serviceId,
  token,
}) {
  const expectedProjects = new Set([
    `projects/${projectNumber}`,
    `projects/${projectId}`,
  ]);
  const expectedService = `services/${serviceId}`;

  let pageToken = '';
  do {
    const query = pageToken
      ? `pageSize=100&pageToken=${encodeURIComponent(pageToken)}`
      : 'pageSize=100';
    const data = await apiRequest({
      method: 'GET',
      path: `billingAccounts/${billingAccountId}/budgets?${query}`,
      token,
      quotaProject: projectId,
    });

    for (const budget of data?.budgets ?? []) {
      if (!budget?.spendCap) continue;
      const projects = budget.budgetFilter?.projects ?? [];
      const services = budget.budgetFilter?.services ?? [];
      const matchesProject = projects.some((p) => expectedProjects.has(p));
      const matchesService = services.includes(expectedService);
      if (matchesProject && matchesService) {
        return budget;
      }
    }

    pageToken = data?.nextPageToken ?? '';
  } while (pageToken);

  return null;
}

async function upsertSpendCap() {
  const billingAccountId = requireEnv('BILLING_ACCOUNT_ID');
  const projectId = requireEnv('PROJECT_ID');
  const projectNumber = requireEnv('PROJECT_NUMBER');
  const serviceId = (process.env.SERVICE_ID ?? 'AEFD-7695-64FA').trim() || 'AEFD-7695-64FA';
  const currencyCode = (process.env.CURRENCY_CODE ?? 'EUR').trim() || 'EUR';
  const amountUnits = requireEnv('AMOUNT_UNITS');
  const displayName = requireEnv('DISPLAY_NAME');

  const parsedUnits = Number(amountUnits);
  if (!Number.isInteger(parsedUnits) || parsedUnits <= 0) {
    throw new Error(`Invalid AMOUNT_UNITS for spend cap: ${amountUnits}`);
  }

  const token = getAccessToken();
  const existing = await findExistingSpendCap({
    billingAccountId,
    projectId,
    projectNumber,
    serviceId,
    token,
  });

  const payload = {
    displayName,
    ownershipScope: 'ALL_USERS',
    budgetFilter: {
      projects: [`projects/${projectNumber}`],
      services: [`services/${serviceId}`],
      calendarPeriod: 'MONTH',
      creditTypesTreatment: 'EXCLUDE_ALL_CREDITS',
    },
    amount: {
      specifiedAmount: {
        currencyCode,
        units: String(parsedUnits),
      },
    },
    thresholdRules: [
      { thresholdPercent: 0.5, spendBasis: 'CURRENT_SPEND' },
      { thresholdPercent: 0.8, spendBasis: 'CURRENT_SPEND' },
      { thresholdPercent: 1.0, spendBasis: 'CURRENT_SPEND' },
    ],
    notificationsRule: {
      enableProjectLevelRecipients: true,
    },
    spendCap: {
      inputState: 'CONFIGURED',
    },
  };

  let result;
  if (existing) {
    // Lifting an enforced cap first is required because GCP rejects other field edits while ENFORCED.
    if (existing.spendCap?.outputState === 'ENFORCED') {
      await apiRequest({
        method: 'PATCH',
        path: `${existing.name}?updateMask=${encodeURIComponent('spendCap.inputState')}`,
        body: { spendCap: { inputState: 'AWAITING_NEXT_PERIOD' } },
        token,
        quotaProject: projectId,
      });
    }

    const updateMask = [
      'displayName',
      'amount',
      'thresholdRules',
      'notificationsRule',
      'ownershipScope',
      'spendCap',
    ].join(',');

    result = await apiRequest({
      method: 'PATCH',
      path: `${existing.name}?updateMask=${encodeURIComponent(updateMask)}`,
      body: payload,
      token,
      quotaProject: projectId,
    });
  } else {
    result = await apiRequest({
      method: 'POST',
      path: `billingAccounts/${billingAccountId}/budgets`,
      body: payload,
      token,
      quotaProject: projectId,
    });
  }

  console.log(
    JSON.stringify(
      {
        action: existing ? 'updated' : 'created',
        name: result?.name,
        displayName: result?.displayName,
        specifiedAmount: result?.amount?.specifiedAmount,
        spendCap: result?.spendCap,
      },
      null,
      2
    )
  );
}

async function deleteSpendCap() {
  const billingAccountId = requireEnv('BILLING_ACCOUNT_ID');
  const projectId = requireEnv('PROJECT_ID');
  const projectNumber = requireEnv('PROJECT_NUMBER');
  const serviceId = (process.env.SERVICE_ID ?? 'AEFD-7695-64FA').trim() || 'AEFD-7695-64FA';

  const token = getAccessToken();
  const existing = await findExistingSpendCap({
    billingAccountId,
    projectId,
    projectNumber,
    serviceId,
    token,
  });

  if (!existing) {
    console.log('No matching spend cap budget found; nothing to delete.');
    return;
  }

  await apiRequest({
    method: 'DELETE',
    path: existing.name,
    token,
    quotaProject: projectId,
  });

  console.log(`Deleted spend cap budget: ${existing.name}`);
}

const command = process.argv[2];
if (command === 'upsert') {
  await upsertSpendCap();
} else if (command === 'delete') {
  await deleteSpendCap();
} else {
  console.error('Usage: node sync-spend-cap.mjs <upsert|delete>');
  process.exit(1);
}
