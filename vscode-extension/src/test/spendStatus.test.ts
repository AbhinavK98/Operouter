import * as assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  computeSpendAlertState,
  formatPerModelBreakdown,
  formatSpendStatusBarText,
} from '../spendStatus';

describe('spend guard status formatter', () => {
  it('computes normal, warning, and critical alert thresholds accurately', () => {
    assert.equal(computeSpendAlertState(1.42, 5.0, 80, 100), 'normal');
    assert.equal(computeSpendAlertState(3.99, 5.0, 80, 100), 'normal');
    assert.equal(computeSpendAlertState(4.0, 5.0, 80, 100), 'warning');
    assert.equal(computeSpendAlertState(4.99, 5.0, 80, 100), 'warning');
    assert.equal(computeSpendAlertState(5.0, 5.0, 80, 100), 'critical');
    assert.equal(computeSpendAlertState(6.2, 5.0, 80, 100), 'critical');
    assert.equal(computeSpendAlertState(10.0, 0, 80, 100), 'normal');
  });

  it('formats status bar text with icon and state suffix', () => {
    assert.equal(
      formatSpendStatusBarText(1.42, 5.0, 'normal'),
      '$(shield) $1.42 / $5.00',
    );
    assert.equal(
      formatSpendStatusBarText(4.2, 5.0, 'warning'),
      '$(warning) $4.20 / $5.00',
    );
    assert.equal(
      formatSpendStatusBarText(5.1, 5.0, 'critical'),
      '$(error) $5.10 / $5.00 (downgraded)',
    );
    assert.equal(
      formatSpendStatusBarText(4.2, 5.0, 'warning', true),
      '$(warning) $4.20 / $5.00 (snoozed)',
    );
  });

  it('sorts per-model spend breakdown descending with accurate percentage share', () => {
    const rows = formatPerModelBreakdown({
      'openai/gpt-4o-mini': 0.25,
      'anthropic/claude-3.7-sonnet': 0.75,
      'zero/model': 0,
    });

    assert.equal(rows.length, 2);
    assert.equal(rows[0].model, 'anthropic/claude-3.7-sonnet');
    assert.equal(rows[0].sharePct, 75);
    assert.equal(rows[1].model, 'openai/gpt-4o-mini');
    assert.equal(rows[1].sharePct, 25);
  });
});

