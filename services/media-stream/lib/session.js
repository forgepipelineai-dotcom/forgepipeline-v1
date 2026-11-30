'use strict';

/**
 * Manages per-call session state for the streaming voice agent.
 */
class Session {
  constructor({ callSid, from, orgName = 'ForgePipeline', agentName = 'Tara' }) {
    this.callSid = callSid;
    this.from = from;         // caller phone number
    this.orgName = orgName;
    this.agentName = agentName;

    // Conversation
    this.history = [];        // [{role: 'assistant'|'user', content: string}]
    this.turns = 0;

    // Lead data
    this.lead = {
      name: '',
      business: '',
      trade: '',
      email: '',
      smsLinkSent: false,
    };

    // State machine
    this.state = 'greeting';  // greeting → listening → thinking → speaking → done
    this.silenceCount = 0;
    this.minTurnsBeforeGoodbye = 2;
    this.bookingSmsRequested = false;
    this.startedAt = Date.now();

    // TTS cancel ref (so we can interrupt if caller speaks during playback)
    this._cancelTTS = null;
    this._cancelLLM = null;
  }

  addUserTurn(text) {
    this.history.push({ role: 'user', content: text });
    this.turns++;
    // Keep history to last 20 turns (10 exchanges) to control token cost
    if (this.history.length > 20) {
      this.history = this.history.slice(-20);
    }
  }

  addAssistantTurn(text) {
    this.history.push({ role: 'assistant', content: text });
  }

  /**
   * Interrupt any in-progress TTS or LLM streaming.
   * Call this when the caller interrupts (barge-in).
   */
  interrupt() {
    if (this._cancelTTS) { this._cancelTTS(); this._cancelTTS = null; }
    if (this._cancelLLM) { this._cancelLLM(); this._cancelLLM = null; }
    this.state = 'listening';
  }

  isActive() {
    return this.state !== 'done';
  }

  durationSeconds() {
    return Math.round((Date.now() - this.startedAt) / 1000);
  }

  toLeadSummary() {
    return {
      callSid: this.callSid,
      from: this.from,
      turns: this.turns,
      durationSeconds: this.durationSeconds(),
      lead: this.lead,
      bookingSmsRequested: this.bookingSmsRequested,
    };
  }
}

module.exports = { Session };
