<?php

declare(strict_types=1);

/**
 * Configuration of the AI Actions plugin.
 *
 * Off by default. The plugin sends ticket content to an external API, so it
 * is switched on deliberately after the steps in docs/INSTALL.md.
 *
 * The API key comes from one source the admin chooses (AiActionsKey): a file
 * outside the web root, the web server's environment, or this form. Stored
 * here, it goes through osTicket's PasswordField, which encrypts it with
 * SECRET_SALT from ost-config.php; plain settings are stored in clear text.
 */

require_once INCLUDE_DIR . 'class.plugin.php';
require_once INCLUDE_DIR . 'class.forms.php';

class AiActionsConfig extends PluginConfig
{
    public function getOptions()
    {
        return array(

            'sec_access' => new SectionBreakField(array(
                'label' => 'Access',
            )),

            'enabled' => new BooleanField(array(
                'label'         => 'AI assistant in the agent panel',
                'default'       => false,
                'configuration' => array(
                    'desc' => 'Shows the chat bubble to agents. Changes still need the '
                            . 'agent\'s own permissions and an explicit confirmation.',
                ),
            )),

            'roles' => new ChoiceField(array(
                'label'         => 'Agents with these primary roles',
                'default'       => '',
                'choices'       => self::roles(),
                'hint'          => 'Only agents whose primary role is selected see the chat. '
                                 . 'Nothing selected means nobody.',
                'configuration' => array('multiselect' => true, 'prompt' => 'None'),
            )),

            'allow_send' => new BooleanField(array(
                'label'         => 'Allow sending replies',
                'default'       => false,
                'configuration' => array(
                    'desc' => 'The AI may plan an email reply to the customer. It is sent only after the agent '
                            . 'clicks Run in a preview that shows the full text and the recipients; it cannot be undone. '
                            . 'Off: replies only as drafts.',
                ),
            )),

            'auto_paused' => new BooleanField(array(
                'label'         => 'Pause all automatic work',
                'default'       => false,
                'configuration' => array(
                    'desc' => 'Emergency stop for AI agents and rules: nothing runs or is sent automatically, '
                            . 'queued jobs wait. The chat keeps working. Rules, AI agents and the log: '
                            . 'scp/ajax.php/ai/admin',
                ),
            )),

            'ai_notice' => new BooleanField(array(
                'label'         => 'AI notice in automatic replies',
                'default'       => true,
                'configuration' => array(
                    'desc' => 'Adds the text below to every reply an AI agent sends on its own. EU AI Act Art. 50(1), '
                            . 'in force since 2 Aug 2026: people must be told they deal with an AI, unless that is obvious '
                            . '(e.g. the sender is named "AI assistant …"). Switch off only then.',
                ),
            )),

            'ai_notice_text' => new TextboxField(array(
                'label'         => 'AI notice text',
                'default'       => 'This reply was written by our AI assistant.',
                'configuration' => array('size' => 60, 'length' => 200),
            )),

            'link_domains' => new TextareaField(array(
                'label'         => 'Allowed link domains',
                'default'       => '',
                'hint'          => 'Automatic replies may only link to these domains (one per line; subdomains included). '
                                 . 'Empty: no links at all. Replies an agent confirms are not affected.',
                'configuration' => array('rows' => 3, 'cols' => 40, 'html' => false, 'length' => 2000),
            )),

            'auto_per_hour' => new TextboxField(array(
                'label'         => 'Automatic replies per hour',
                'default'       => '20',
                'hint'          => 'For the whole help desk. Per ticket: at most 1 a day and 3 in total.',
                'configuration' => array('size' => 6, 'length' => 4, 'validator' => 'number'),
            )),

            'sec_notify' => new SectionBreakField(array(
                'label' => 'Mail about new tickets',
            )),

            'fallback_on' => new BooleanField(array(
                'label'         => 'Assign when the AI didn\'t',
                'default'       => true,
                'configuration' => array(
                    'desc' => 'A new ticket that is still unassigned after the wait below (no rule, failed run, limit, '
                            . 'proposal waiting, AI left it unassigned) goes to the agent below, with osTicket\'s '
                            . 'assignment alert saying why. Needed when osTicket\'s "New ticket" alert is off.',
                ),
            )),

            'fallback_minutes' => new TextboxField(array(
                'label'         => 'Wait (minutes)',
                'default'       => '10',
                'hint'          => '5 to 1440. The cron must run at least this often.',
                'configuration' => array('size' => 6, 'length' => 4, 'validator' => 'number'),
            )),

            'notify_agent' => new ChoiceField(array(
                'label'   => 'Agent for these tickets and the summary',
                'default' => '',
                'choices' => self::agents(),
                'hint'    => 'Nobody selected: the department\'s manager.',
                'configuration' => array('prompt' => 'Department manager'),
            )),

            'digest_on' => new BooleanField(array(
                'label'         => 'Weekly summary',
                'default'       => false,
                'configuration' => array(
                    'desc' => 'Once a week, a mail to the agent above: tickets AI agents closed without a mail '
                            . '(also under a lead ticket), fallback assignments, failed runs.',
                ),
            )),

            'digest_day' => new ChoiceField(array(
                'label'   => 'Summary on',
                'default' => '1',
                'choices' => array('1' => 'Monday', '2' => 'Tuesday', '3' => 'Wednesday', '4' => 'Thursday',
                                   '5' => 'Friday', '6' => 'Saturday', '7' => 'Sunday'),
            )),

            'digest_hour' => new TextboxField(array(
                'label'         => 'Summary from (hour)',
                'default'       => '8',
                'hint'          => '0 to 23, in that agent\'s time zone.',
                'configuration' => array('size' => 4, 'length' => 2, 'validator' => 'number'),
            )),

            'sec_api' => new SectionBreakField(array(
                'label' => 'Claude API',
            )),

            'key_source' => new ChoiceField(array(
                'label'   => 'Where the API key comes from',
                'default' => 'file',
                'choices' => array(
                    'file'   => 'Key file on the server (recommended)',
                    'env'    => 'Environment variable ANTHROPIC_API_KEY',
                    'stored' => 'Stored here, encrypted',
                ),
                'hint'    => 'Only the chosen source is used. File: never in the database or a backup of it. '
                           . 'Environment: set by the server admin, e.g. in the PHP settings of the panel. '
                           . 'Stored here: encrypted with osTicket\'s secret from ost-config.php; someone with '
                           . 'both the database and the files can decrypt it.',
            )),

            'key_file' => new TextboxField(array(
                'label'         => 'API key file',
                'default'       => '',
                'hint'          => 'For "Key file": absolute path to a file that contains only the API key, '
                                 . 'outside the osTicket directory and readable by the web server. On Plesk: '
                                 . '/var/www/vhosts/example.com/private/anthropic.key (your domain instead of example.com)',
                'configuration' => array('size' => 60, 'length' => 255),
            )),

            'key_stored' => new PasswordField(array(
                'label'         => 'API key',
                'required'      => false,
                'hint'          => 'For "Stored here": paste the key (sk-ant-…). It is never shown again; '
                                 . 'leaving the box empty keeps the stored key.',
                'configuration' => array('size' => 60, 'length' => 300, 'key' => 'studio-prisma:ai-actions'),
            )),

            'key_stored_clear' => new BooleanField(array(
                'label'         => 'Remove the stored key',
                'default'       => false,
                'configuration' => array('desc' => 'Deletes the key stored here when you save.'),
            )),

            'model' => new ChoiceField(array(
                'label'   => 'Model',
                'default' => 'claude-sonnet-5-6',
                'choices' => array(
                    'claude-sonnet-5-6'     => 'Anthropic: Claude Sonnet 5.6',
                    'claude-sonnet-5-5'     => 'Anthropic: Claude Sonnet 5.5',
                    'claude-opus-5-5'       => 'Anthropic: Claude Opus 5.5 (strongest, dearer)',
                    'gpt-6.1-sol'           => 'OpenAI: GPT-6.1 Sol',
                    'gpt-6.1-terra'         => 'OpenAI: GPT-6.1 Terra (cheaper)',
                    'mistral-large-latest'  => 'Mistral (EU): Mistral Large',
                    'mistral-medium-latest' => 'Mistral (EU): Mistral Medium (cheaper)',
                ),
                'hint'    => 'The provider follows from the model; the API key must be one of that provider. '
                           . 'Environment variable: ANTHROPIC_API_KEY, OPENAI_API_KEY or MISTRAL_API_KEY. '
                           . 'PDFs and images in attachments are read by Claude models only.',
            )),

            'effort' => new ChoiceField(array(
                'label'   => 'Effort',
                'default' => 'low',
                'choices' => array(
                    'low'    => 'Low (fast, cheapest; enough for most requests)',
                    'medium' => 'Medium',
                    'high'   => 'High (slow, for long or tangled threads)',
                ),
            )),

            'fetch_domains' => new TextareaField(array(
                'label'         => 'Pages the assistant may read',
                'default'       => '',
                'hint'          => 'Claude models only. The assistant may open links from the ticket that point to these '
                                 . 'domains (one per line; subdomains included), e.g. a vendor\'s security advisory. '
                                 . 'Anthropic fetches the page, not this server. Empty: no pages are read.',
                'configuration' => array('rows' => 3, 'cols' => 40, 'html' => false, 'length' => 2000),
            )),

            'sec_look' => new SectionBreakField(array(
                'label' => 'Appearance',
            )),

            'assistant_name' => new TextboxField(array(
                'label'         => 'Name of the assistant',
                'default'       => '',
                'hint'          => 'Shown in the window header and on the bubble, e.g. "Prisma". '
                                 . 'Empty: "AI assistant" in the agent\'s language.',
                'configuration' => array('size' => 30, 'length' => 60),
            )),

            'assistant_icon' => new ChoiceField(array(
                'label'   => 'Icon',
                'default' => 'sparkles',
                'choices' => array(
                    'sparkles' => 'Sparkles',
                    'robot'    => 'Robot',
                    'chat'     => 'Speech bubble',
                    'bulb'     => 'Light bulb',
                    'bolt'     => 'Lightning bolt',
                    'initial'  => 'First letter of the name',
                    'image'    => 'Own image (below)',
                ),
                'hint'    => 'In the round bubble and as the picture next to the name.',
            )),

            'assistant_image' => new TextboxField(array(
                'label'         => 'Own image',
                'default'       => '',
                'hint'          => 'For "Own image": an https:// address or a path on this server, e.g. '
                                 . '/logo-square.png. Square images look best; it is shown round.',
                'configuration' => array('size' => 60, 'length' => 500),
            )),

            'accent' => new TextboxField(array(
                'label'         => 'Accent colour',
                'default'       => '',
                'hint'          => 'Hex colour for the bubble, your own messages and the main buttons, e.g. '
                                 . '#330066. Empty: the theme\'s colour.',
                'configuration' => array('size' => 10, 'length' => 7),
            )),

            'welcome' => new TextareaField(array(
                'label'         => 'Welcome text',
                'default'       => '',
                'hint'          => 'Shown in an empty conversation, plain text. Empty: a short built-in hint.',
                'configuration' => array('rows' => 3, 'cols' => 60, 'html' => false, 'length' => 500),
            )),

            'sec_history' => new SectionBreakField(array(
                'label' => 'Conversations',
            )),

            'history_days' => new TextboxField(array(
                'label'         => 'Keep earlier conversations (days)',
                'default'       => '90',
                'hint'          => 'Conversations ended with "New" or after 12 hours idle stay readable for '
                                 . 'their agent under "Earlier conversations". 0 = not kept.',
                'configuration' => array('size' => 6, 'length' => 4, 'validator' => 'number'),
            )),

            'sec_limits' => new SectionBreakField(array(
                'label' => 'Limits per day',
            )),

            'daily_requests' => new TextboxField(array(
                'label'         => 'Messages',
                'default'       => '100',
                'hint'          => 'Chat messages to the AI per agent and day. 0 = no limit.',
                'configuration' => array('size' => 8, 'length' => 6, 'validator' => 'number'),
            )),

            'daily_tokens' => new TextboxField(array(
                'label'         => 'Tokens',
                'default'       => '500000',
                'hint'          => 'Input plus output tokens per agent and day. A message costs about '
                                 . '1,000 to 5,000. 0 = no limit.',
                'configuration' => array('size' => 12, 'length' => 10, 'validator' => 'number'),
            )),

            'agent_daily_requests' => new TextboxField(array(
                'label'         => 'AI agents: runs',
                'default'       => '500',
                'hint'          => 'Rule runs per AI agent and day. 0 = no limit. When reached, runs fail '
                                 . 'until midnight, the fallback assigns, and the admin gets one mail a day.',
                'configuration' => array('size' => 8, 'length' => 6, 'validator' => 'number'),
            )),

            'agent_daily_tokens' => new TextboxField(array(
                'label'         => 'AI agents: tokens',
                'default'       => '2000000',
                'hint'          => 'Input plus output tokens per AI agent and day. A triage run costs about '
                                 . '20,000 to 35,000. 0 = no limit.',
                'configuration' => array('size' => 12, 'length' => 10, 'validator' => 'number'),
            )),

            'thread_chars' => new TextboxField(array(
                'label'         => 'Thread length',
                'default'       => '12000',
                'hint'          => 'Characters of the ticket thread the AI reads, newest first '
                                 . '(2,000 to 50,000). More context, more tokens.',
                'configuration' => array('size' => 8, 'length' => 6, 'validator' => 'number'),
            )),
        );
    }

    /**
     * Runs before the form is written. A pasted key must look like one; the
     * "remove" box deletes the stored key (PasswordField itself never saves
     * an empty value, it treats it as "unchanged").
     */
    function pre_save(&$config, &$errors)
    {
        $pasted = is_string($config['key_stored'] ?? null) ? trim($config['key_stored']) : '';
        $clear = !empty($config['key_stored_clear']);
        if ($clear && $pasted !== '') {
            $errors['err'] = 'Either paste a new API key or remove the stored one, not both.';
            return false;
        }
        $accent = is_string($config['accent'] ?? null) ? trim($config['accent']) : '';
        if ($accent !== '' && !preg_match('/^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i', $accent)) {
            $errors['err'] = 'Accent colour: a hex colour such as #330066, or empty.';
            return false;
        }
        $image = is_string($config['assistant_image'] ?? null) ? trim($config['assistant_image']) : '';
        if ($image !== '' && AiActionsController::imageUrl($image) === '') {
            $errors['err'] = 'Own image: an https:// address or a path starting with /, without spaces or quotes.';
            return false;
        }
        $model = AiActionsController::keyList($config['model'] ?? null, '/^[a-z0-9.-]+$/')[0] ?? 'claude-sonnet-5-6';
        $provider = AiActionsController::provider($model);
        if ($pasted !== '' && !AiActionsKey::isKey($pasted, $provider)) {
            $names = array('anthropic' => 'Anthropic (sk-ant-…)', 'openai' => 'OpenAI (sk-…)', 'mistral' => 'Mistral (32 letters and digits)');
            $errors['err'] = 'That doesn\'t look like an API key of ' . $names[$provider] . ', the provider of the chosen model. Nothing was saved.';
            return false;
        }
        if ($pasted !== '') {
            $config['key_stored'] = $pasted;
        }
        if ($clear) {
            $this->set('key_stored', '');
            unset($config['key_stored']);
        }
        $config['key_stored_clear'] = false;
        return true;
    }

    /** @return array<int, string> active human agents, staff ID => name */
    private static function agents(): array
    {
        $out = array();
        if (!class_exists('Staff')) {
            return $out;
        }
        foreach (Staff::objects()->filter(array('isactive' => 1))->order_by('firstname') as $s) {
            if (class_exists('AiActionsAgents') && AiActionsAgents::isAgent((int) $s->getId())) {
                continue;
            }
            $out[(int) $s->getId()] = (string) $s->getName();
        }
        return $out;
    }

    /** @return array<int, string> role ID => name */
    private static function roles(): array
    {
        $out = array();
        if (!class_exists('Role')) {
            return $out;
        }
        foreach (Role::objects()->order_by('name') as $role) {
            $out[(int) $role->getId()] = (string) $role->getName();
        }
        return $out;
    }
}
