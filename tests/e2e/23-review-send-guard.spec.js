// @ts-check
// 0.8.2, review of 2026-11-28:
//   F4  an automatic reply went to every collaborator (reply-to "all"), the
//       send guard counted their addresses as known, and an automatic run
//       could read every open ticket of the same customer
//   F8  an automatic sub-ticket carried the model's subject
const { test, expect } = require('@playwright/test');
const { env, seed, requireSeed, sql, php } = require('./support');

requireSeed();
const NS = `plugin.${seed.plugin.id}.instance.${seed.plugin.instance}`;
const SUPPORT = Number(sql("SELECT id FROM ost_department WHERE name='Support'"));
const ROLE = Number(sql('SELECT MIN(id) FROM ost_role'));
const MAIL = `http://127.0.0.1:${env.SPA_MAIL_PORT || 8027}/api/v1`;
const ADMIN = seed.agents.admin;
const CC = 'carol.cc@acme.example';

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

function newTicket(subject, message) {
  return Number(php(`$e = array(); $t = Ticket::create(array('email' => 'alice@acme.example', 'name' => 'Alice Acme', 'subject' => '${subject}',`
    + ` 'message' => '${message}', 'deptId' => ${SUPPORT}, 'ip' => '127.0.0.1', 'source' => 'API'), $e, 'api', false, false);`
    + ' echo $t ? $t->getId() : 0;'));
}

/** Adds an active collaborator; returns how many active ones the ticket has. */
function addCollaborator(id) {
  return Number(php(`$t = Ticket::lookup(${id}); $u = User::fromVars(array('email' => '${CC}', 'name' => 'Carol CC')); $e = array();`
    + ' $c = $t->getThread()->addCollaborator($u, array(), $e, false); if ($c) { $c->active = true; $c->save(); }'
    + ` echo Ticket::lookup(${id})->getNumActiveCollaborators();`));
}

const cron = () => php('AiActionsRules::schedule(); AiActionsJobs::cron();');
const number = (id) => sql(`SELECT number FROM ost_ticket WHERE ticket_id=${id}`);

/** Replies to the customer about this ticket: who they went to. */
async function replyMails(request, id) {
  const list = await (await request.get(`${MAIL}/search?query=${encodeURIComponent(number(id))}`)).json();
  return (list.messages || [])
    .filter((m) => m.To.some((t) => t.Address.toLowerCase() === 'alice@acme.example'))
    .map((m) => ({
      to: m.To.map((t) => t.Address.toLowerCase()),
      cc: (m.Cc || []).map((t) => t.Address.toLowerCase()),
    }));
}

test.beforeAll(() => {
  AGENT = Number(php(`$r = AiActionsAgents::create('Review Bot', ${SUPPORT}, ${ROLE}, '', ''); echo $r['id'];`));
});

test.beforeEach(() => {
  sql('DELETE FROM ost_ai_actions_rule');
  sql('DELETE FROM ost_ai_actions_job');
  sql('DELETE FROM ost_ai_actions_log');
  setting('link_domains', null);
  setting('allow_send', null);
});

test.afterAll(() => {
  sql('DELETE FROM ost_ai_actions_rule');
  setting('allow_send', null);
});

test('F4: an automatic reply goes to the ticket owner only, no collaborators', async ({ request }) => {
  rule('Reply owner', { trigger: 'customer_message', task: 'send a reply', actions: ['send_reply'], mode: 'auto', per_day: 5 });
  const id = newTicket('Owner only', 'How does it work?');
  expect(addCollaborator(id)).toBe(1);
  await request.delete(`${MAIL}/messages`);
  php(`$t = Ticket::lookup(${id}); $t->postMessage(array('message' => 'Any news?', 'userId' => $t->getUserId()), 'API');`);
  cron();

  expect(sql(`SELECT sent FROM ost_ai_actions_log WHERE ticket_id=${id} AND mode='auto'`)).toBe('1');
  const got = await replyMails(request, id);
  expect(got).toHaveLength(1);
  expect(got[0].to).toEqual(['alice@acme.example']);
  expect(got[0].cc).toEqual([]);
  // No separate mail to the collaborator either.
  const all = await (await request.get(`${MAIL}/search?query=${encodeURIComponent('to:' + CC)}`)).json();
  expect(all.messages || []).toHaveLength(0);
});

test('F4: a reply an agent confirms still reaches the collaborators', async ({ request }) => {
  setting('allow_send', '1');
  const id = newTicket('Confirmed reply', 'Hello');
  expect(addCollaborator(id)).toBe(1);
  await request.delete(`${MAIL}/messages`);
  const r = php(`$r = AiActionsExecutor::run(Ticket::lookup(${id}), Staff::lookup(${ADMIN}), 'send_reply', array('text' => 'Hello all'));`
    + ' echo $r["ok"] ? "ok" : json_encode($r);');
  expect(r).toBe('ok');
  const got = await replyMails(request, id);
  expect(got).toHaveLength(1);
  expect(got[0].cc).toEqual([CC]);
  // The preview names them, as before.
  expect(php(`echo AiActionsChoices::recipients(Ticket::lookup(${id}));`)).toContain(`Cc: Carol CC <${CC}>`);
  expect(php(`echo AiActionsChoices::recipients(Ticket::lookup(${id}), true);`)).not.toContain('Cc:');
});

test('F4: the send guard no longer counts a collaborator\'s address as known', () => {
  const id = newTicket('Guard address', 'Hello');
  expect(addCollaborator(id)).toBe(1);
  const reasons = php(`$g = AiActionsGuard::check(Ticket::lookup(${id}), 'We copied ${CC} on this.', array('task' => ''), null);`
    + ' echo implode(",", $g["reasons"]);');
  expect(reasons.split(',')).toContain('address');
  // The owner's own address is still fine (the reviewer is missing here, so that is the only reason).
  const owner = php(`$g = AiActionsGuard::check(Ticket::lookup(${id}), 'We wrote to alice@acme.example.', array('task' => ''), null);`
    + ' echo implode(",", $g["reasons"]);');
  expect(owner).toBe('review_unavailable');
});

test('F4: an automatic run reads linked tickets only, not every open ticket of the customer', () => {
  const lead = newTicket('Lead candidate', 'First request');
  const id = newTicket('New request', 'Second request');
  const read = (candidates) => php(`$r = AiActionsReaders::run('read_related_ticket', array('number' => '${number(lead)}'),`
    + ` Ticket::lookup(${id}), Staff::lookup(${ADMIN}), 'UTC', true, true, ${candidates});`
    + ' echo is_array($r) ? "blocks" : $r;');
  expect(read('true')).toContain('<ticket_data>');
  expect(read('false')).toContain('Only the parent');
  // Linked as parent: readable in both modes.
  sql(`UPDATE ost_ticket SET ticket_pid=${lead} WHERE ticket_id=${id}`);
  expect(read('false')).toContain('<ticket_data>');
});

test('F8: an automatic sub-ticket gets a fixed subject, the model\'s goes into its note', () => {
  rule('Split one', { trigger: 'new_ticket', task: 'create a sub-ticket', actions: ['create_subticket'], mode: 'auto' });
  const parent = newTicket('Split me', 'Two things');
  cron();
  const child = Number(sql(`SELECT ticket_id FROM ost_ticket WHERE ticket_pid=${parent} LIMIT 1`));
  expect(child).toBeGreaterThan(0);
  const subject = sql(`SELECT subject FROM ost_ticket__cdata WHERE ticket_id=${child}`);
  expect(subject).toMatch(new RegExp(`^(Sub-ticket of|Unter-Ticket zu) #${number(parent)}$`));
  const note = sql(`SELECT e.body FROM ost_thread_entry e JOIN ost_thread t ON t.id=e.thread_id
    WHERE t.object_type='T' AND t.object_id=${child} AND e.type='N' ORDER BY e.id LIMIT 1`);
  expect(note).toContain('Fake sub-ticket');
  expect(note).toContain('Split off from the parent.');
});

// Fail closed: content the send guard can't check word by word.
function attach(id, name, type, data) {
  return Number(php(`$f = array('name' => '${name}', 'type' => '${type}', 'data' => '${data}');`
    + ` $e = Ticket::lookup(${id})->getThread()->getEntries()->order_by('id')->first();`
    + ` $file = AttachmentFile::create($f); $fid = is_object($file) ? $file->getId() : (int) $file;`
    + ` $a = $e->createAttachment(array('id' => $fid, 'name' => '${name}')); echo $a ? $a->getId() : 0;`));
}
const replies = (id) => Number(sql(`SELECT COUNT(*) FROM ost_thread_entry e JOIN ost_thread t ON t.id=e.thread_id
  WHERE t.object_type='T' AND t.object_id=${id} AND e.type='R'`));
const customerMessage = (id, text) => php(`$t = Ticket::lookup(${id}); $t->postMessage(array('message' => '${text}', 'userId' => $t->getUserId()), 'API');`);

for (const [what, task, file, reason] of [
  ['a PDF it read', 'read the attachment and send a reply', ['invoice.pdf', 'application/pdf', '%PDF-1.4 fake'], 'unchecked_file'],
  ['a web page it fetched', 'fetch the page and send a reply', null, 'unchecked_fetch'],
]) {
  test(`fail closed: after ${what}, the reply waits as a proposal, nothing is sent`, () => {
    rule(`Reply ${reason}`, { trigger: 'customer_message', task, actions: ['send_reply'], mode: 'auto', per_day: 5 });
    const id = newTicket(`Unchecked ${reason}`, 'See attached');
    if (file) expect(attach(id, ...file)).toBeGreaterThan(0);
    const before = replies(id);
    customerMessage(id, 'Any news?');
    cron();
    expect(replies(id)).toBe(before);
    const log = sql(`SELECT CONCAT(sent, ' ', guard) FROM ost_ai_actions_log WHERE ticket_id=${id} AND mode='auto'`);
    expect(log).toMatch(new RegExp(`^0 .*${reason}`));
    expect(sql(`SELECT CONCAT(state, ' ', changes) FROM ost_ai_actions_proposal WHERE ticket_id=${id}`)).toMatch(/^open .*send_reply/);
  });
}

test('fail closed: a text attachment is checked, so the reply still goes out', () => {
  rule('Reply text file', { trigger: 'customer_message', task: 'read the attachment and send a reply', actions: ['send_reply'], mode: 'auto', per_day: 5 });
  const id = newTicket('Checked text', 'See attached');
  expect(attach(id, 'order.txt', 'text/plain', 'Order 4711')).toBeGreaterThan(0);
  const before = replies(id);
  customerMessage(id, 'Any news?');
  cron();
  expect(replies(id)).toBe(before + 1);
  expect(Number(sql(`SELECT COUNT(*) FROM ost_ai_actions_proposal WHERE ticket_id=${id}`))).toBe(0);
});
