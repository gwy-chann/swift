import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  parseDurationToMinutes,
  formatMinutesLabel,
  computeBenchmarkSuggestion
} from '../pricing-utils.ts';

describe('Duration Parsing & Benchmark Rate Suggestions (SIAA-126)', () => {
  it('parses standard minute formats accurately', () => {
    assert.equal(parseDurationToMinutes('15m'), 15);
    assert.equal(parseDurationToMinutes('45 mins'), 45);
    assert.equal(parseDurationToMinutes('60 min'), 60);
    assert.equal(parseDurationToMinutes('90 minutes'), 90);
    assert.equal(parseDurationToMinutes('30'), 30);
    assert.equal(parseDurationToMinutes('  20m  '), 20);
  });

  it('parses hour and compound hour+minute formats accurately', () => {
    assert.equal(parseDurationToMinutes('1h'), 60);
    assert.equal(parseDurationToMinutes('1.5h'), 90);
    assert.equal(parseDurationToMinutes('1.5 hrs'), 90);
    assert.equal(parseDurationToMinutes('2 hours'), 120);
    assert.equal(parseDurationToMinutes('1h 30m'), 90);
    assert.equal(parseDurationToMinutes('2 hrs 15 mins'), 135);
  });

  it('returns null for empty, zero, negative, or unparseable durations', () => {
    assert.equal(parseDurationToMinutes(''), null);
    assert.equal(parseDurationToMinutes('   '), null);
    assert.equal(parseDurationToMinutes('TBD'), null);
    assert.equal(parseDurationToMinutes('0m'), null);
    assert.equal(parseDurationToMinutes('-15m'), null);
    assert.equal(parseDurationToMinutes('0h'), null);
  });

  it('formats minutes cleanly into compact labels', () => {
    assert.equal(formatMinutesLabel(15), '15m');
    assert.equal(formatMinutesLabel(45), '45m');
    assert.equal(formatMinutesLabel(60), '60m (1h)');
    assert.equal(formatMinutesLabel(90), '90m (1.5h)');
    assert.equal(formatMinutesLabel(120), '120m (2h)');
  });

  it('computes benchmark suggestion from duration string and active hourly rate', () => {
    const suggestion = computeBenchmarkSuggestion('45m', 450);
    assert.ok(suggestion, 'Expected a valid benchmark suggestion');
    assert.equal(suggestion.minutes, 45);
    assert.equal(suggestion.hourlyRate, 450);
    assert.equal(suggestion.suggestedFee, 337.5);
    assert.equal(suggestion.formattedDuration, '45m');

    const hourHalf = computeBenchmarkSuggestion('1.5 hrs', 500);
    assert.ok(hourHalf);
    assert.equal(hourHalf.minutes, 90);
    assert.equal(hourHalf.suggestedFee, 750);

    assert.equal(computeBenchmarkSuggestion('TBD', 450), null);
    assert.equal(computeBenchmarkSuggestion('45m', 0), null);
  });
});
