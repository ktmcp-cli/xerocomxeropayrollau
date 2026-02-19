import axios from 'axios';
import { getConfig, setConfig, hasValidToken } from './config.js';

const XERO_BASE_URL = 'https://api.xero.com/payroll.xro/1.0';
const XERO_AUTH_URL = 'https://identity.xero.com/connect/token';
const XERO_CONNECTIONS_URL = 'https://api.xero.com/connections';

async function refreshAccessToken() {
  const clientId = getConfig('clientId');
  const clientSecret = getConfig('clientSecret');
  const refreshToken = getConfig('refreshToken');

  if (!refreshToken) {
    throw new Error('No refresh token available. Please run: xerocomxeropayrollau auth login');
  }

  const credentials = Buffer.from(`${clientId}:${clientSecret}`).toString('base64');

  try {
    const response = await axios.post(XERO_AUTH_URL, new URLSearchParams({
      grant_type: 'refresh_token',
      refresh_token: refreshToken
    }), {
      headers: {
        'Authorization': `Basic ${credentials}`,
        'Content-Type': 'application/x-www-form-urlencoded'
      }
    });

    const { access_token, refresh_token, expires_in } = response.data;
    setConfig('accessToken', access_token);
    if (refresh_token) setConfig('refreshToken', refresh_token);
    setConfig('tokenExpiry', Date.now() + (expires_in * 1000));

    return access_token;
  } catch (error) {
    const msg = error.response?.data?.error_description || error.message;
    throw new Error(`Token refresh failed: ${msg}`);
  }
}

async function getAccessToken() {
  if (hasValidToken()) {
    return getConfig('accessToken');
  }
  return await refreshAccessToken();
}

export async function exchangeCodeForTokens(code, redirectUri) {
  const clientId = getConfig('clientId');
  const clientSecret = getConfig('clientSecret');

  if (!clientId || !clientSecret) {
    throw new Error('Client ID and secret not configured. Run: xerocomxeropayrollau config set --client-id <id> --client-secret <secret>');
  }

  const credentials = Buffer.from(`${clientId}:${clientSecret}`).toString('base64');

  try {
    const response = await axios.post(XERO_AUTH_URL, new URLSearchParams({
      grant_type: 'authorization_code',
      code,
      redirect_uri: redirectUri
    }), {
      headers: {
        'Authorization': `Basic ${credentials}`,
        'Content-Type': 'application/x-www-form-urlencoded'
      }
    });

    const { access_token, refresh_token, expires_in } = response.data;
    setConfig('accessToken', access_token);
    setConfig('refreshToken', refresh_token);
    setConfig('tokenExpiry', Date.now() + (expires_in * 1000));

    return response.data;
  } catch (error) {
    const msg = error.response?.data?.error_description || error.message;
    throw new Error(`Token exchange failed: ${msg}`);
  }
}

export async function getConnections() {
  const token = await getAccessToken();

  try {
    const response = await axios.get(XERO_CONNECTIONS_URL, {
      headers: {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json'
      }
    });
    return response.data;
  } catch (error) {
    handleApiError(error);
  }
}

async function apiRequest(method, endpoint, data = null, params = null) {
  const token = await getAccessToken();
  const tenantId = getConfig('tenantId');

  if (!tenantId) {
    throw new Error('No tenant ID configured. Please run: xerocomxeropayrollau auth login');
  }

  const config = {
    method,
    url: `${XERO_BASE_URL}${endpoint}`,
    headers: {
      'Authorization': `Bearer ${token}`,
      'Xero-tenant-id': tenantId,
      'Accept': 'application/json',
      'Content-Type': 'application/json'
    }
  };

  if (params) config.params = params;
  if (data) config.data = data;

  try {
    const response = await axios(config);
    return response.data;
  } catch (error) {
    handleApiError(error);
  }
}

function handleApiError(error) {
  if (error.response) {
    const status = error.response.status;
    const data = error.response.data;

    if (status === 401) {
      throw new Error('Authentication failed. Your token may have expired. Run: xerocomxeropayrollau auth login');
    } else if (status === 403) {
      throw new Error('Access forbidden. Check your API permissions.');
    } else if (status === 404) {
      throw new Error('Resource not found.');
    } else if (status === 429) {
      throw new Error('Rate limit exceeded. Please wait before retrying.');
    } else {
      const message = data?.Detail || data?.Message || data?.message || JSON.stringify(data);
      throw new Error(`API Error (${status}): ${message}`);
    }
  } else if (error.request) {
    throw new Error('No response from Xero API. Check your internet connection.');
  } else {
    throw error;
  }
}

// ============================================================
// EMPLOYEES
// ============================================================

export async function listEmployees(params = {}) {
  const data = await apiRequest('GET', '/Employees', null, params);
  return data.Employees || [];
}

export async function getEmployee(employeeId) {
  const data = await apiRequest('GET', `/Employees/${employeeId}`);
  return (data.Employees || [])[0] || null;
}

export async function createEmployee(employee) {
  const data = await apiRequest('POST', '/Employees', { Employees: [employee] });
  return (data.Employees || [])[0] || null;
}

// ============================================================
// PAY RUNS
// ============================================================

export async function listPayRuns(params = {}) {
  const data = await apiRequest('GET', '/PayRuns', null, params);
  return data.PayRuns || [];
}

export async function getPayRun(payRunId) {
  const data = await apiRequest('GET', `/PayRuns/${payRunId}`);
  return (data.PayRuns || [])[0] || null;
}

export async function createPayRun(payRun) {
  const data = await apiRequest('POST', '/PayRuns', { PayRuns: [payRun] });
  return (data.PayRuns || [])[0] || null;
}

// ============================================================
// PAYSLIPS
// ============================================================

export async function listPayslips(payRunId) {
  const data = await apiRequest('GET', `/Payslip`, null, { PayRunID: payRunId });
  return data.Payslip || [];
}

export async function getPayslip(payslipId) {
  const data = await apiRequest('GET', `/Payslip/${payslipId}`);
  return (data.Payslip || [])[0] || null;
}

// ============================================================
// LEAVE APPLICATIONS
// ============================================================

export async function listLeaveApplications(params = {}) {
  const data = await apiRequest('GET', '/LeaveApplications', null, params);
  return data.LeaveApplications || [];
}

export async function getLeaveApplication(leaveApplicationId) {
  const data = await apiRequest('GET', `/LeaveApplications/${leaveApplicationId}`);
  return (data.LeaveApplications || [])[0] || null;
}

export async function createLeaveApplication(leaveApplication) {
  const data = await apiRequest('POST', '/LeaveApplications', { LeaveApplications: [leaveApplication] });
  return (data.LeaveApplications || [])[0] || null;
}

// ============================================================
// TIMESHEETS
// ============================================================

export async function listTimesheets(params = {}) {
  const data = await apiRequest('GET', '/Timesheets', null, params);
  return data.Timesheets || [];
}

export async function getTimesheet(timesheetId) {
  const data = await apiRequest('GET', `/Timesheets/${timesheetId}`);
  return (data.Timesheets || [])[0] || null;
}

export async function createTimesheet(timesheet) {
  const data = await apiRequest('POST', '/Timesheets', { Timesheets: [timesheet] });
  return (data.Timesheets || [])[0] || null;
}

// ============================================================
// SUPERANNUATION
// ============================================================

export async function listSuperfunds(params = {}) {
  const data = await apiRequest('GET', '/Superfunds', null, params);
  return data.Superfunds || [];
}

export async function getSuperfund(superfundId) {
  const data = await apiRequest('GET', `/Superfunds/${superfundId}`);
  return (data.Superfunds || [])[0] || null;
}
