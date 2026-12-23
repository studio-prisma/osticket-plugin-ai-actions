// @ts-check
// 0.8.3: a ticket filter closes a ticket while the mail is fetched, and the
// rule runs in the same cron process; tickets an AI agent set to be looked
// at later reach a person on that date, not after ten minutes.
const { test, expect } = require('@playwright/test');
const { env, seed, requireSeed, sql, php } = require('./support');

requireSeed();
const NS = `plugin.${seed.plugin.id}.instance.${seed.plugin.instance}`;
const SUPPORT = Number(sql("SELECT id FROM ost_department WHERE name='Support'"));
const ROLE = Number(sql('SELECT MIN(id) FROM ost_role'));
const CLOSED = seed.status.closed;
const MAIL = `http://127.0.0.1:${env.SPA_MAIL_PORT || 8027}/api/v1`;
const ADMIN = seed.agents.admin;
const HOLD = 'e2e-hold';
const FILTER = 'e2e close success';

test.describe.configure({ timeout: 120000 });

let AGENT = 0;

function setting(key, value) {
  sql(`DELETE FROM ost_config WHERE namespace='${NS}' AND \`key\`='${key}'`);
  if (value !== null) {
    sql(`INSERT INTO ost_config (namespace, \`key\`, value, updated) VALUES ('${NS}', '${key}', '${value}', NOW())`);
  }
}

function rule(name, config) {
  const json = JSON.stringify(Object.assign({ agent: AGENT, depts: [SUPPORT] }, config)).replace(/'/g, "\\'");
  return Number(php(`$c = AiActionsRules::normalise(json_decode('${json}', true));`
    + ` db_query(sprintf("INSERT INTO %s (name, active, position, config, updated) VALUES (%s, 1, 0, %s, NOW())",`
    + ` AiActionsRules::table(), db_input('${name}'), db_input(json_encode($c)))); echo db_insert_id();`));
}

const create = (subject, message, origin = 'api') => `$e = array(); $t = Ticket::create(array('email' => 'alice@acme.example',`
  + ` 'name' => 'Alice Acme', 'subject' => '${subject}', 'message' => '${message}', 'deptId' => ${SUPPORT}, 'ip' => '127.0.0.1',`
  + ` 'source' => 'API'${origin === 'Email' ? ", 'emailId' => 1" : ''}), $e,'${origin}', false, false); echo $t ? $t->getId() : 0;`;
const CRON = 'AiActionsRules::schedule(); AiActionsJobs::cron(); AiActionsNotify::cron();';
const cron = () => php(CRON);
const newTicket = (subject, message) => Number(php(create(subject, message)));
const state = (id) => sql(`SELECT s.state FROM ost_ticket t JOIN ost_ticket_status s ON s.id=t.status_id WHERE t.ticket_id=${id}`);
const log = (id) => sql(`SELECT GROUP_CONCAT(CONCAT(mode, '/', answer, '/', tokens) ORDER BY id) FROM ost_ai_actions_log WHERE ticket_id=${id}`);
const assignee = (id) => Number(sql(`SELECT staff_id FROM ost_ticket WHERE ticket_id=${id}`));

function dropFilter() {
  sql(`DELETE r FROM ost_filter_rule r JOIN ost_filter f ON f.id=r.filter_id WHERE f.name='${FILTER}'`);
  sql(`DELETE a FROM ost_filter_action a JOIN ost_filter f ON f.id=a.filter_id WHERE f.name='${FILTER}'`);
  sql(`DELETE FROM ost_filter WHERE name='${FILTER}'`);
}

/** The fallback only looks at what this test made. */
function holdOthers(except) {
  sql(`INSERT INTO ost_ai_actions_log (rule_id, ticket_id, agent_id, mode, answer, results, guard, created)
    SELECT 0, t.ticket_id, 0, 'fallback', '${HOLD}', '[]', '[]', NOW() FROM ost_ticket t WHERE t.ticket_id NOT IN (${except.join(',')})`);
}

test.beforeAll(() => {
  AGENT = Number(php(`$r = AiActionsAgents::create('Later Bot', ${SUPPORT}, ${ROLE}, '', ''); echo $r['id'];`));
});

test.beforeEach(() => {
  dropFilter();
  sql('DELETE FROM ost_ai_actions_rule');
  sql('DELETE FROM ost_ai_actions_job');
  sql('DELETE FROM ost_ai_actions_log');
  setting('fallback_on', '0');
  setting('notify_agent', null);
});

test.afterAll(() => {
  dropFilter();
  sql('DELETE FROM ost_ai_actions_rule');
  sql(`DELETE FROM ost_ai_actions_log WHERE answer='${HOLD}'`);
  setting('fallback_on', null);
  setting('notify_agent', null);
});

test('closed by a ticket filter, rule in the same cron process: no model call', () => {
  const field = (name) => sql(`SELECT f.id FROM ost_form_field f JOIN ost_form o ON o.id=f.form_id WHERE o.type='T' AND f.name='${name}'`);
  sql(`INSERT INTO ost_filter (execorder, isactive, match_all_rules, stop_onmatch, target, email_id, name, created, updated)
    VALUES (1, 1, 1, 0, 'Email', 0, '${FILTER}', NOW(), NOW())`);
  const f = sql(`SELECT id FROM ost_filter WHERE name='${FILTER}'`);
  // Subject and text: the same subject with another text is a failure report.
  sql(`INSERT INTO ost_filter_rule (filter_id, what, how, val, isactive, notes, created, updated) VALUES
    (${f}, 'field.${field('subject')}', 'equal', 'Update notification', 1, '', NOW(), NOW()),
    (${f}, 'field.${field('message')}', 'contains', 'successfully updated', 1, '', NOW(), NOW())`);
  sql(`INSERT INTO ost_filter_action (filter_id, sort, type, configuration, updated)
    VALUES (${f}, 1, 'status', '{\\"status_id\\":${CLOSED}}', NOW())`);
  rule('Same process', { trigger: 'new_ticket', task: 'priority high', actions: ['set_priority'], mode: 'auto' });

  const ok = Number(php(create('Update notification', 'The packages were successfully updated.', 'Email') + CRON));
  expect(ok).toBeGreaterThan(0);
  expect(state(ok)).toBe('closed');
  expect(log(ok)).toBe('skip/closed/0');

  const failed = Number(php(create('Update notification', 'There was an issue with the update.', 'Email') + CRON));
  expect(state(failed)).toBe('open');
  expect(log(failed)).toContain('auto/');
});

test('put aside with a due date: assigned at that date, not after ten minutes', async ({ request }) => {
  rule('Watch', { trigger: 'new_ticket', task: 'set it due and a note', actions: ['set_due_date', 'add_internal_note'], mode: 'auto' });
  const id = newTicket('Watch this', 'Nothing to do yet');
  const urgent = newTicket('Watch urgent', 'Nothing to do yet');
  const plain = newTicket('Not put aside', 'Hello');
  cron();
  expect(sql(`SELECT duedate > NOW() FROM ost_ticket WHERE ticket_id=${id}`)).toBe('1');
  // The same run without a due date: the fallback takes it as before.
  sql(`UPDATE ost_ticket SET duedate=NULL WHERE ticket_id=${plain}`);
  php(`$t = Ticket::lookup(${urgent}); foreach (DynamicFormEntry::forTicket($t->getId()) as $f) { if ($a = $f->getAnswer('priority')) {`
    + ` $a->setValue(Priority::lookup(array('priority' => 'high'))); $a->save(); } }`);
  expect(sql(`SELECT p.priority FROM ost_ticket__cdata c JOIN ost_ticket_priority p ON p.priority_id=c.priority WHERE c.ticket_id=${urgent}`)).toBe('high');

  sql(`UPDATE ost_ticket SET created = NOW() - INTERVAL 20 MINUTE WHERE ticket_id IN (${id},${urgent},${plain})`);
  sql("REPLACE INTO ost_ai_actions_state (name, value) VALUES ('fallback_since', UNIX_TIMESTAMP(NOW() - INTERVAL 30 DAY))");
  holdOthers([id, urgent, plain]);
  setting('fallback_on', '1');
  setting('notify_agent', `{"${ADMIN}":"Test Admin"}`);
  cron();
  expect(assignee(id)).toBe(0);
  expect(assignee(urgent)).toBe(ADMIN);
  expect(assignee(plain)).toBe(ADMIN);

  // A week later: due, and older than the fallback otherwise looks back.
  await request.delete(`${MAIL}/messages`);
  sql(`UPDATE ost_ticket SET created = NOW() - INTERVAL 7 DAY, duedate = NOW() - INTERVAL 1 MINUTE WHERE ticket_id=${id}`);
  cron();
  expect(assignee(id)).toBe(ADMIN);
  expect(sql(`SELECT GROUP_CONCAT(answer) FROM ost_ai_actions_log WHERE ticket_id=${id} AND mode='fallback'`)).toBe('due');
  const note = sql(`SELECT e.body FROM ost_thread_entry e JOIN ost_thread t ON t.id=e.thread_id
    WHERE t.object_type='T' AND t.object_id=${id} AND e.type='N' ORDER BY e.id DESC LIMIT 1`);
  expect(note).toContain('Time to check');
  // Once only.
  sql(`UPDATE ost_ticket SET staff_id=0 WHERE ticket_id=${id}`);
  cron();
  expect(assignee(id)).toBe(0);
});
