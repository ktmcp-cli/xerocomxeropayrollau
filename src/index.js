import { Command } from 'commander';
import chalk from 'chalk';
import ora from 'ora';
import { createServer } from 'http';
import { getConfig, setConfig, isConfigured } from './config.js';
import {
  exchangeCodeForTokens,
  getConnections,
  listEmployees,
  getEmployee,
  createEmployee,
  listPayRuns,
  getPayRun,
  createPayRun,
  listPayslips,
  getPayslip,
  listLeaveApplications,
  getLeaveApplication,
  createLeaveApplication,
  listTimesheets,
  getTimesheet,
  createTimesheet,
  listSuperfunds,
  getSuperfund
} from './api.js';

const program = new Command();

function printSuccess(message) {
  console.log(chalk.green('✓') + ' ' + message);
}

function printError(message) {
  console.error(chalk.red('✗') + ' ' + message);
}

function printTable(data, columns) {
  if (!data || data.length === 0) {
    console.log(chalk.yellow('No results found.'));
    return;
  }
  const widths = {};
  columns.forEach(col => {
    widths[col.key] = col.label.length;
    data.forEach(row => {
      const val = String(col.format ? col.format(row[col.key], row) : (row[col.key] ?? ''));
      if (val.length > widths[col.key]) widths[col.key] = val.length;
    });
    widths[col.key] = Math.min(widths[col.key], 40);
  });
  const header = columns.map(col => col.label.padEnd(widths[col.key])).join('  ');
  console.log(chalk.bold(chalk.cyan(header)));
  console.log(chalk.dim('─'.repeat(header.length)));
  data.forEach(row => {
    const line = columns.map(col => {
      const val = String(col.format ? col.format(row[col.key], row) : (row[col.key] ?? ''));
      return val.substring(0, widths[col.key]).padEnd(widths[col.key]);
    }).join('  ');
    console.log(line);
  });
  console.log(chalk.dim(`\n${data.length} result(s)`));
}

function printJson(data) {
  console.log(JSON.stringify(data, null, 2));
}

async function withSpinner(message, fn) {
  const spinner = ora(message).start();
  try {
    const result = await fn();
    spinner.stop();
    return result;
  } catch (error) {
    spinner.stop();
    throw error;
  }
}

function requireAuth() {
  if (!isConfigured()) {
    printError('Xero credentials not configured.');
    console.log('\nRun the following to configure:');
    console.log(chalk.cyan('  xerocomxeropayrollau config set --client-id <id> --client-secret <secret>'));
    console.log(chalk.cyan('  xerocomxeropayrollau auth login'));
    process.exit(1);
  }
}

program
  .name('xerocomxeropayrollau')
  .description(chalk.bold('Xero Payroll AU CLI') + ' - Australian payroll from your terminal')
  .version('1.0.0');

const configCmd = program.command('config').description('Manage CLI configuration');

configCmd
  .command('set')
  .description('Set configuration values')
  .option('--client-id <id>', 'Xero OAuth2 Client ID')
  .option('--client-secret <secret>', 'Xero OAuth2 Client Secret')
  .option('--tenant-id <id>', 'Xero Tenant/Organisation ID')
  .action((options) => {
    if (options.clientId) {
      setConfig('clientId', options.clientId);
      printSuccess('Client ID set');
    }
    if (options.clientSecret) {
      setConfig('clientSecret', options.clientSecret);
      printSuccess('Client Secret set');
    }
    if (options.tenantId) {
      setConfig('tenantId', options.tenantId);
      printSuccess('Tenant ID set');
    }
    if (!options.clientId && !options.clientSecret && !options.tenantId) {
      printError('No options provided. Use --client-id, --client-secret, or --tenant-id');
    }
  });

configCmd
  .command('show')
  .description('Show current configuration')
  .action(() => {
    const clientId = getConfig('clientId');
    const clientSecret = getConfig('clientSecret');
    const tenantId = getConfig('tenantId');
    const hasToken = !!getConfig('accessToken');
    console.log(chalk.bold('\nXero Payroll AU CLI Configuration\n'));
    console.log('Client ID:     ', clientId ? chalk.green(clientId) : chalk.red('not set'));
    console.log('Client Secret: ', clientSecret ? chalk.green('*'.repeat(8)) : chalk.red('not set'));
    console.log('Tenant ID:     ', tenantId ? chalk.green(tenantId) : chalk.yellow('not set'));
    console.log('Access Token:  ', hasToken ? chalk.green('set') : chalk.red('not set'));
    console.log('');
  });

const authCmd = program.command('auth').description('Manage authentication');

authCmd
  .command('login')
  .description('Authenticate with Xero via OAuth 2.0')
  .option('--port <port>', 'Local callback port', '8765')
  .action(async (options) => {
    if (!isConfigured()) {
      printError('Please configure your credentials first:');
      console.log(chalk.cyan('  xerocomxeropayrollau config set --client-id <id> --client-secret <secret>'));
      process.exit(1);
    }
    const clientId = getConfig('clientId');
    const port = parseInt(options.port);
    const redirectUri = `http://localhost:${port}/callback`;
    const authUrl = new URL('https://login.xero.com/identity/connect/authorize');
    authUrl.searchParams.set('response_type', 'code');
    authUrl.searchParams.set('client_id', clientId);
    authUrl.searchParams.set('redirect_uri', redirectUri);
    authUrl.searchParams.set('scope', 'offline_access payroll.employees payroll.payruns payroll.payslip payroll.timesheets payroll.settings');
    authUrl.searchParams.set('state', Math.random().toString(36).substring(7));
    console.log(chalk.bold('\nXero Payroll AU OAuth 2.0 Login\n'));
    console.log('Open this URL in your browser to authenticate:\n');
    console.log(chalk.cyan(authUrl.toString()));
    console.log('\nWaiting for callback on port', port, '...\n');
    await new Promise((resolve, reject) => {
      const server = createServer(async (req, res) => {
        const url = new URL(req.url, `http://localhost:${port}`);
        if (url.pathname === '/callback') {
          const code = url.searchParams.get('code');
          const error = url.searchParams.get('error');
          if (error) {
            res.writeHead(400, { 'Content-Type': 'text/html' });
            res.end('<h1>Authentication Failed</h1><p>Error: ' + error + '</p>');
            server.close();
            reject(new Error(`OAuth error: ${error}`));
            return;
          }
          if (!code) {
            res.writeHead(400, { 'Content-Type': 'text/html' });
            res.end('<h1>Authentication Failed</h1><p>No code received.</p>');
            server.close();
            reject(new Error('No authorization code received'));
            return;
          }
          try {
            const spinner = ora('Exchanging code for tokens...').start();
            await exchangeCodeForTokens(code, redirectUri);
            spinner.succeed('Tokens obtained');
            const connectionsSpinner = ora('Fetching organisations...').start();
            const connections = await getConnections();
            connectionsSpinner.stop();
            if (connections && connections.length > 0) {
              const tenant = connections[0];
              setConfig('tenantId', tenant.tenantId);
              printSuccess(`Connected to organisation: ${chalk.bold(tenant.tenantName)}`);
            }
            res.writeHead(200, { 'Content-Type': 'text/html' });
            res.end('<h1>Authentication Successful!</h1><p>You can close this tab and return to your terminal.</p>');
            server.close();
            resolve();
          } catch (err) {
            res.writeHead(500, { 'Content-Type': 'text/html' });
            res.end('<h1>Authentication Failed</h1><p>' + err.message + '</p>');
            server.close();
            reject(err);
          }
        } else {
          res.writeHead(404);
          res.end('Not found');
        }
      });
      server.listen(port, () => {});
      server.on('error', reject);
    });
  });

authCmd
  .command('status')
  .description('Check authentication status')
  .action(async () => {
    const spinner = ora('Checking auth status...').start();
    try {
      const connections = await getConnections();
      spinner.stop();
      printSuccess('Authenticated with Xero');
      if (connections && connections.length > 0) {
        console.log('\nConnected organisations:');
        connections.forEach(c => {
          const current = c.tenantId === getConfig('tenantId');
          console.log(`  ${current ? chalk.green('*') : ' '} ${c.tenantId}  ${chalk.bold(c.tenantName)}`);
        });
      }
    } catch (error) {
      spinner.stop();
      printError('Not authenticated: ' + error.message);
      process.exit(1);
    }
  });

const employeesCmd = program.command('employees').description('Manage employees');

employeesCmd
  .command('list')
  .description('List employees')
  .option('--json', 'Output as JSON')
  .action(async (options) => {
    requireAuth();
    try {
      const employees = await withSpinner('Fetching employees...', () => listEmployees());
      if (options.json) {
        printJson(employees);
        return;
      }
      printTable(employees, [
        { key: 'EmployeeID', label: 'ID', format: (v) => v?.substring(0, 8) },
        { key: 'FirstName', label: 'First Name' },
        { key: 'LastName', label: 'Last Name' },
        { key: 'Email', label: 'Email' },
        { key: 'Status', label: 'Status' }
      ]);
    } catch (error) {
      printError(error.message);
      process.exit(1);
    }
  });

employeesCmd
  .command('get <employee-id>')
  .description('Get a specific employee')
  .option('--json', 'Output as JSON')
  .action(async (employeeId, options) => {
    requireAuth();
    try {
      const employee = await withSpinner('Fetching employee...', () => getEmployee(employeeId));
      if (!employee) {
        printError('Employee not found');
        process.exit(1);
      }
      if (options.json) {
        printJson(employee);
        return;
      }
      console.log(chalk.bold('\nEmployee Details\n'));
      console.log('Employee ID:  ', chalk.cyan(employee.EmployeeID));
      console.log('Name:         ', chalk.bold(`${employee.FirstName} ${employee.LastName}`));
      console.log('Email:        ', employee.Email || 'N/A');
      console.log('Status:       ', employee.Status);
    } catch (error) {
      printError(error.message);
      process.exit(1);
    }
  });

const payrunsCmd = program.command('payruns').description('Manage pay runs');

payrunsCmd
  .command('list')
  .description('List pay runs')
  .option('--json', 'Output as JSON')
  .action(async (options) => {
    requireAuth();
    try {
      const payruns = await withSpinner('Fetching pay runs...', () => listPayRuns());
      if (options.json) {
        printJson(payruns);
        return;
      }
      printTable(payruns, [
        { key: 'PayRunID', label: 'ID', format: (v) => v?.substring(0, 8) },
        { key: 'PayrollCalendarID', label: 'Calendar ID', format: (v) => v?.substring(0, 8) },
        { key: 'PayRunPeriodStartDate', label: 'Period Start' },
        { key: 'PayRunPeriodEndDate', label: 'Period End' },
        { key: 'PayRunStatus', label: 'Status' }
      ]);
    } catch (error) {
      printError(error.message);
      process.exit(1);
    }
  });

payrunsCmd
  .command('get <payrun-id>')
  .description('Get a specific pay run')
  .option('--json', 'Output as JSON')
  .action(async (payrunId, options) => {
    requireAuth();
    try {
      const payrun = await withSpinner('Fetching pay run...', () => getPayRun(payrunId));
      if (!payrun) {
        printError('Pay run not found');
        process.exit(1);
      }
      if (options.json) {
        printJson(payrun);
        return;
      }
      console.log(chalk.bold('\nPay Run Details\n'));
      console.log('Pay Run ID:      ', chalk.cyan(payrun.PayRunID));
      console.log('Status:          ', payrun.PayRunStatus);
      console.log('Period Start:    ', payrun.PayRunPeriodStartDate);
      console.log('Period End:      ', payrun.PayRunPeriodEndDate);
    } catch (error) {
      printError(error.message);
      process.exit(1);
    }
  });

const payslipsCmd = program.command('payslips').description('View payslips');

payslipsCmd
  .command('list')
  .description('List payslips')
  .requiredOption('--payrun-id <id>', 'Pay run ID')
  .option('--json', 'Output as JSON')
  .action(async (options) => {
    requireAuth();
    try {
      const payslips = await withSpinner('Fetching payslips...', () => listPayslips(options.payrunId));
      if (options.json) {
        printJson(payslips);
        return;
      }
      printTable(payslips, [
        { key: 'PayslipID', label: 'ID', format: (v) => v?.substring(0, 8) },
        { key: 'EmployeeID', label: 'Employee ID', format: (v) => v?.substring(0, 8) },
        { key: 'FirstName', label: 'First Name' },
        { key: 'LastName', label: 'Last Name' }
      ]);
    } catch (error) {
      printError(error.message);
      process.exit(1);
    }
  });

const leaveCmd = program.command('leave').description('Manage leave applications');

leaveCmd
  .command('list')
  .description('List leave applications')
  .option('--json', 'Output as JSON')
  .action(async (options) => {
    requireAuth();
    try {
      const leave = await withSpinner('Fetching leave applications...', () => listLeaveApplications());
      if (options.json) {
        printJson(leave);
        return;
      }
      printTable(leave, [
        { key: 'LeaveApplicationID', label: 'ID', format: (v) => v?.substring(0, 8) },
        { key: 'EmployeeID', label: 'Employee ID', format: (v) => v?.substring(0, 8) },
        { key: 'LeaveTypeID', label: 'Leave Type', format: (v) => v?.substring(0, 8) },
        { key: 'StartDate', label: 'Start Date' },
        { key: 'EndDate', label: 'End Date' }
      ]);
    } catch (error) {
      printError(error.message);
      process.exit(1);
    }
  });

const timesheetsCmd = program.command('timesheets').description('Manage timesheets');

timesheetsCmd
  .command('list')
  .description('List timesheets')
  .option('--json', 'Output as JSON')
  .action(async (options) => {
    requireAuth();
    try {
      const timesheets = await withSpinner('Fetching timesheets...', () => listTimesheets());
      if (options.json) {
        printJson(timesheets);
        return;
      }
      printTable(timesheets, [
        { key: 'TimesheetID', label: 'ID', format: (v) => v?.substring(0, 8) },
        { key: 'EmployeeID', label: 'Employee ID', format: (v) => v?.substring(0, 8) },
        { key: 'StartDate', label: 'Start Date' },
        { key: 'EndDate', label: 'End Date' },
        { key: 'Status', label: 'Status' }
      ]);
    } catch (error) {
      printError(error.message);
      process.exit(1);
    }
  });

const superfundsCmd = program.command('superfunds').description('View superannuation funds');

superfundsCmd
  .command('list')
  .description('List superannuation funds')
  .option('--json', 'Output as JSON')
  .action(async (options) => {
    requireAuth();
    try {
      const superfunds = await withSpinner('Fetching superfunds...', () => listSuperfunds());
      if (options.json) {
        printJson(superfunds);
        return;
      }
      printTable(superfunds, [
        { key: 'SuperFundID', label: 'ID', format: (v) => v?.substring(0, 8) },
        { key: 'Type', label: 'Type' },
        { key: 'Name', label: 'Name' },
        { key: 'ABN', label: 'ABN' }
      ]);
    } catch (error) {
      printError(error.message);
      process.exit(1);
    }
  });

program.parse(process.argv);

if (process.argv.length <= 2) {
  program.help();
}
