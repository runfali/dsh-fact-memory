import assert from "node:assert/strict";
import { createServer } from "node:http";
import { test } from "node:test";
import { callCustomText, modelRefOf, streamHostText } from "../src/llm.js";

/**
 * Serve one reply per request (a function receives the request index) and keep
 * every request body, so a test can assert both the answer and what was sent.
 */
async function serve(replies) {
  const state = { bodies: [] };
  const server = createServer((request, response) => {
    let body = "";
    request.on("data", (chunk) => (body += chunk));
    request.on("end", () => {
      state.bodies.push(JSON.parse(body));
      const index = state.bodies.length - 1;
      const reply = typeof replies === "function" ? replies(index, state.bodies[index]) : replies[Math.min(index, replies.length - 1)];
      const status = reply && typeof reply === "object" ? reply.status ?? 200 : 200;
      const text = reply && typeof reply === "object" ? reply.text : reply;
      response.writeHead(status, { "content-type": "application/json" });
      response.end(text);
    });
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  state.url = `http://127.0.0.1:${server.address().port}/v1`;
  state.close = () => new Promise((resolve) => server.close(resolve));
  return state;
}

const ask = (url, extra = {}) =>
  callCustomText({ baseUrl: url, model: "small", apiKeyEnv: "" }, { system: "s", prompt: "p", timeoutMs: 5000, ...extra });

const body = (payload) => JSON.stringify(payload);

test("a JSON body followed by a stray SSE terminator still yields its text", async () => {
  // What the gateway on 10.200.0.5:20128 does: a complete chat.completion body
  // with `data: [DONE]` appended, which used to fail JSON.parse and surface as
  // "custom model returned no text".
  const server = await serve([`${body({ choices: [{ message: { content: '{"facts":[]}' } }] })}data: [DONE]\n\n`]);
  try {
    assert.equal(await ask(server.url), '{"facts":[]}');
  } finally {
    await server.close();
  }
});

test("content parts, legacy completions and Responses bodies are all understood", async () => {
  const parts = body({ choices: [{ message: { content: [{ type: "text", text: '{"facts"' }, { type: "text", text: ":[]}" }] } }] });
  const legacy = body({ choices: [{ text: '{"facts":[]}' }] });
  const responses = body({ output: [{ content: [{ type: "text", text: '{"facts":[]}' }] }] });
  const flat = body({ output_text: '{"facts":[]}' });
  for (const reply of [parts, legacy, responses, flat]) {
    const server = await serve([reply]);
    try {
      assert.equal(await ask(server.url), '{"facts":[]}');
    } finally {
      await server.close();
    }
  }
});

test("an SSE stream whose deltas carry content parts still yields its text", async () => {
  const chunk = body({ choices: [{ delta: { content: [{ type: "text", text: '{"facts":[]}' }] } }] });
  const server = await serve([`\n\ndata: ${chunk}\n\ndata: [DONE]\n\n`]);
  try {
    assert.equal(await ask(server.url), '{"facts":[]}');
  } finally {
    await server.close();
  }
});

test("an empty answer is retried once without response_format", async () => {
  const server = await serve((index) =>
    index === 0 ? body({ choices: [{ message: { content: "" } }] }) : body({ choices: [{ message: { content: '{"facts":[]}' } }] }),
  );
  try {
    assert.equal(await ask(server.url), '{"facts":[]}');
    assert.equal(server.bodies.length, 2);
    assert.deepEqual(server.bodies[0].response_format, { type: "json_object" });
    assert.equal(server.bodies[1].response_format, undefined);
  } finally {
    await server.close();
  }
});

test("an answer that only fills reasoning_content says so", async () => {
  const server = await serve([
    body({ choices: [{ message: { content: "", reasoning_content: "let me think about the facts" }, finish_reason: "stop" }] }),
  ]);
  try {
    await assert.rejects(() => ask(server.url), /reasoning_content/);
  } finally {
    await server.close();
  }
});

test("a token-budget stop with no content names the budget instead of the body", async () => {
  const server = await serve([body({ choices: [{ message: { content: "" }, finish_reason: "length" }] })]);
  try {
    await assert.rejects(() => ask(server.url), /maxTokens/);
  } finally {
    await server.close();
  }
});

test("a model that rejects max_tokens is retried with max_completion_tokens", async () => {
  const server = await serve((index, sent) =>
    sent.max_completion_tokens !== undefined
      ? body({ choices: [{ message: { content: '{"facts":[]}' } }] })
      : { status: 400, text: body({ error: { message: "Unsupported parameter: max_tokens. Use max_completion_tokens instead." } }) },
  );
  try {
    assert.equal(await ask(server.url), '{"facts":[]}');
    const last = server.bodies[server.bodies.length - 1];
    assert.equal(last.max_completion_tokens, 2048);
    assert.equal(last.max_tokens, undefined);
  } finally {
    await server.close();
  }
});

test("a 200 carrying an error payload reports the endpoint's own message", async () => {
  const server = await serve([body({ error: { message: "quota exceeded" } })]);
  try {
    await assert.rejects(() => ask(server.url), /quota exceeded/);
  } finally {
    await server.close();
  }
});

test("thinking is switched off with every known spelling and the accepted one is remembered", async () => {
  const server = await serve([body({ choices: [{ message: { content: '{"facts":[]}' }, finish_reason: "stop" }] })]);
  try {
    assert.equal(await ask(server.url), '{"facts":[]}');
    const first = server.bodies[0];
    // The model behind "custom model returned no text" ignores reasoning_effort
    // and only obeys chat_template_kwargs; every spelling goes out together,
    // including DeepSeek's own `thinking` switch.
    assert.deepEqual(first.chat_template_kwargs, { enable_thinking: false });
    assert.equal(first.enable_thinking, false);
    assert.equal(first.reasoning_effort, "none");
    assert.deepEqual(first.thinking, { type: "disabled" });
    // The widest shape was accepted, so the next call starts there instead of
    // probing the endpoint again.
    assert.equal(await ask(server.url), '{"facts":[]}');
    assert.deepEqual(server.bodies[1].chat_template_kwargs, { enable_thinking: false });
    assert.equal(server.bodies.length, 2);
  } finally {
    await server.close();
  }
});

test("a gateway that refuses the OpenAI spellings settles on thinking:disabled", async () => {
  const server = await serve((index, sent) =>
    sent.chat_template_kwargs !== undefined || sent.enable_thinking !== undefined || sent.reasoning_effort !== undefined
      ? { status: 400, text: body({ error: { message: "Unrecognized request argument supplied" } }) }
      : body({ choices: [{ message: { content: '{"facts":[]}' } }] }),
  );
  try {
    assert.equal(await ask(server.url), '{"facts":[]}');
    // full → legacy → thinking: a DeepSeek-style endpoint only hears its own
    // field, so that one must survive to the last rung.
    assert.equal(server.bodies.length, 3);
    assert.deepEqual(server.bodies[0].chat_template_kwargs, { enable_thinking: false });
    assert.equal(server.bodies[1].chat_template_kwargs, undefined);
    assert.equal(server.bodies[1].enable_thinking, false);
    assert.deepEqual(server.bodies[2].thinking, { type: "disabled" });
    assert.equal(server.bodies[2].enable_thinking, undefined);
    assert.equal(server.bodies[2].reasoning_effort, undefined);
  } finally {
    await server.close();
  }
});

test("an endpoint that refuses every thinking-off spelling still gets a plain request", async () => {
  const server = await serve((index, sent) =>
    sent.thinking !== undefined || sent.chat_template_kwargs !== undefined || sent.enable_thinking !== undefined || sent.reasoning_effort !== undefined
      ? { status: 400, text: body({ error: { message: "Unrecognized request argument supplied" } }) }
      : body({ choices: [{ message: { content: '{"facts":[]}' } }] }),
  );
  try {
    assert.equal(await ask(server.url), '{"facts":[]}');
    assert.equal(server.bodies.length, 4);
    assert.equal(server.bodies[3].thinking, undefined);
    assert.equal(server.bodies[3].enable_thinking, undefined);
    assert.equal(server.bodies[3].reasoning_effort, undefined);
  } finally {
    await server.close();
  }
});

test("a truncated answer gets one doubled budget before any retry without response_format", async () => {
  const server = await serve((index) =>
    index === 0
      ? body({ choices: [{ message: { content: "" }, finish_reason: "length" }] })
      : body({ choices: [{ message: { content: '{"facts":[]}' } }] }),
  );
  try {
    assert.equal(await ask(server.url, { maxTokens: 1024 }), '{"facts":[]}');
    assert.deepEqual(server.bodies.map((sent) => sent.max_tokens), [1024, 2048]);
  } finally {
    await server.close();
  }
});

test("a gateway 502 for a budget-cut structured reply is retried with a doubled budget", async () => {
  const server = await serve((index) =>
    index === 0
      ? { status: 502, text: body({ error: { type: "structured_output_failed", code: "structured_output_failed", message: "structured output was incomplete (finish_reason=length); increase the output budget" } }) }
      : body({ choices: [{ message: { content: '{"facts":[]}' } }] }),
  );
  try {
    assert.equal(await ask(server.url, { thinking: true, reasoningEffort: "low", maxTokens: 6144 }), '{"facts":[]}');
    assert.equal(server.bodies.length, 2);
    assert.equal(server.bodies[0].max_tokens, 6144);
    assert.equal(server.bodies[1].max_tokens, 8192);
    assert.equal(server.bodies[0].reasoning_effort, "low");
    assert.equal(server.bodies[0].enable_thinking, undefined);
    assert.equal(server.bodies[0].thinking, undefined);
  } finally {
    await server.close();
  }
});

test("a picked off effort turns thinking off even when the switch is on", async () => {
  const server = await serve([body({ choices: [{ message: { content: '{"facts":[]}' } }] })]);
  try {
    assert.equal(await ask(server.url, { thinking: true, reasoningEffort: "off" }), '{"facts":[]}');
    assert.equal(server.bodies[0].reasoning_effort, "none");
    assert.equal(server.bodies[0].enable_thinking, false);
  } finally {
    await server.close();
  }
});

test("a picked effort turns thinking on even when the switch is off", async () => {
  const server = await serve([body({ choices: [{ message: { content: '{"facts":[]}' } }] })]);
  try {
    assert.equal(await ask(server.url, { thinking: false, reasoningEffort: "low" }), '{"facts":[]}');
    const sent = server.bodies[0];
    assert.equal(sent.reasoning_effort, "low");
    assert.equal(sent.enable_thinking, undefined);
    assert.equal(sent.chat_template_kwargs, undefined);
    assert.equal(sent.thinking, undefined);
  } finally {
    await server.close();
  }
});

test("an off effort with the switch on remembers the accepted off shape", async () => {
  const server = await serve((index, sent) => {
    const onlyThinkingField =
      sent.thinking && sent.thinking.type === "disabled"
      && sent.reasoning_effort === undefined
      && sent.enable_thinking === undefined
      && sent.chat_template_kwargs === undefined;
    return onlyThinkingField
      ? body({ choices: [{ message: { content: '{"facts":[]}' } }] })
      : { status: 400, text: body({ error: { message: "unknown field enable_thinking" } }) };
  });
  try {
    assert.equal(await ask(server.url, { thinking: true, reasoningEffort: "off" }), '{"facts":[]}');
    assert.equal(await ask(server.url, { thinking: true, reasoningEffort: "off" }), '{"facts":[]}');
    assert.equal(server.bodies.length, 4, "two rejections, one accepted probe, then the cached shape");
    assert.deepEqual(server.bodies[2].thinking, { type: "disabled" });
    assert.deepEqual(server.bodies[3].thinking, { type: "disabled" });
    assert.equal(server.bodies[3].enable_thinking, undefined);
    assert.equal(server.bodies[3].reasoning_effort, undefined);
  } finally {
    await server.close();
  }
});

test("an endpoint that refuses reasoning_effort loses only that field and remembers", async () => {
  const schema = { type: "object", properties: { facts: { type: "array" } }, required: ["facts"], additionalProperties: false };
  const server = await serve((index, sent) => sent.reasoning_effort !== undefined
    ? { status: 400, text: body({ error: { message: "unknown field reasoning_effort" } }) }
    : body({ choices: [{ message: { content: '{"facts":[]}' } }] }));
  try {
    assert.equal(await ask(server.url, { thinking: true, reasoningEffort: "low", schema }), '{"facts":[]}');
    assert.equal(await ask(server.url, { thinking: true, reasoningEffort: "high", schema }), '{"facts":[]}');
    assert.equal(server.bodies.length, 3, "one 400 without the field, then both calls skip it");
    assert.equal(server.bodies[0].reasoning_effort, "low");
    assert.equal(server.bodies[0].response_format.type, "json_schema");
    assert.equal(server.bodies[1].reasoning_effort, undefined);
    assert.equal(server.bodies[1].response_format.type, "json_schema");
    assert.equal(server.bodies[2].reasoning_effort, undefined);
    assert.equal(server.bodies[2].response_format.type, "json_schema");
  } finally {
    await server.close();
  }
});

test("a model that spends the whole budget thinking is reported, never retried", async () => {
  const server = await serve([
    body({ choices: [{ message: { content: "", reasoning_content: "x".repeat(1200) }, finish_reason: "length" }] }),
  ]);
  try {
    await assert.rejects(() => ask(server.url, { maxTokens: 512 }), /reasoning_content \(1200 chars\)/);
    // A bigger budget is only more thinking for this model, so no second call.
    assert.equal(server.bodies.length, 1);
    assert.equal(server.bodies[0].max_tokens, 512);
  } finally {
    await server.close();
  }
});

test("a host that refuses the effort by failing the stream is retried, not surfaced", async () => {
  // The host validates the id against the model's capability list and answers
  // with a finish reason, not a throw: provider "opencode-go" model
  // "deepseek-v4.1-flash" does not support reasoning effort "none". That used to
  // escape as "model stopped early" instead of trying the next candidate.
  const efforts = [];
  const llm = {
    stream(options) {
      efforts.push(options.reasoningEffort);
      return (async function* streamed() {
        if (options.reasoningEffort !== undefined) {
          yield {
            type: "finish",
            reason: {
              kind: "error",
              failure: { message: `provider "opencode-go" model "deepseek-v4.1-flash" does not support reasoning effort "${options.reasoningEffort}"` },
            },
          };
          return;
        }
        yield { type: "text-delta", text: '{"facts":[]}' };
        yield { type: "finish", reason: { kind: "stop" } };
      })();
    },
  };
  const text = await streamHostText(llm, {
    provider: "opencode-go",
    model: "deepseek-v4.1-flash",
    thinking: false,
    system: "s",
    prompt: "p",
    timeoutMs: 5000,
  });
  assert.equal(text, '{"facts":[]}');
  assert.deepEqual(efforts, ["none", "off", "minimal", undefined]);
});

test("a stream that failed for another reason is not retried over efforts", async () => {
  const efforts = [];
  const llm = {
    stream(options) {
      efforts.push(options.reasoningEffort);
      return (async function* streamed() {
        yield { type: "finish", reason: { kind: "error", failure: { message: "rate limited" } } };
      })();
    },
  };
  await assert.rejects(
    () => streamHostText(llm, { provider: "host-x", model: "m-rate", thinking: false, system: "s", prompt: "p", timeoutMs: 5000 }),
    /model stopped early: rate limited/,
  );
  assert.equal(efforts.length, 1);
});

test("a model ref splits on the first slash and refuses anything ambiguous", () => {
  assert.deepEqual(modelRefOf("opencode-go/deepseek-v4.1-flash"), { provider: "opencode-go", model: "deepseek-v4.1-flash" });
  // A model id may itself contain slashes (an aggregator prefix); the provider
  // id never does, so only the first separator counts.
  assert.deepEqual(modelRefOf(" openrouter/anthropic/claude-3.5 "), { provider: "openrouter", model: "anthropic/claude-3.5" });
  // Stray spaces around the separator are trimmed, not baked into the ids.
  assert.deepEqual(modelRefOf(" a / b "), { provider: "a", model: "b" });
  assert.equal(modelRefOf(""), null);
  assert.equal(modelRefOf("no-slash"), null);
  assert.equal(modelRefOf("/leading"), null);
  assert.equal(modelRefOf("trailing/"), null);
});

test("a picked effort is sent as-is and degrades to not thinking when refused", async () => {
  const efforts = [];
  const llm = {
    stream(options) {
      efforts.push(options.reasoningEffort);
      return (async function* streamed() {
        if (options.reasoningEffort === "high") {
          yield {
            type: "finish",
            reason: { kind: "error", failure: { message: 'provider "p" model "m" does not support reasoning effort "high"' } },
          };
          return;
        }
        yield { type: "text-delta", text: "ok" };
        yield { type: "finish", reason: { kind: "stop" } };
      })();
    },
  };
  const text = await streamHostText(llm, {
    provider: "p",
    model: "m-picked",
    thinking: false,
    reasoningEffort: "high",
    system: "s",
    prompt: "p",
    timeoutMs: 5000,
  });
  assert.equal(text, "ok");
  // The pick goes first; the off-ladder follows so a stale choice cannot fail
  // every extraction pass.
  assert.deepEqual(efforts, ["high", "none"]);
});

test("a picked off-effort leads the ladder instead of the default order", async () => {
  const efforts = [];
  const llm = {
    stream(options) {
      efforts.push(options.reasoningEffort);
      return (async function* streamed() {
        yield { type: "text-delta", text: "ok" };
        yield { type: "finish", reason: { kind: "stop" } };
      })();
    },
  };
  const text = await streamHostText(llm, {
    provider: "p",
    model: "m-off",
    thinking: false,
    reasoningEffort: "minimal",
    system: "s",
    prompt: "p",
    timeoutMs: 5000,
  });
  assert.equal(text, "ok");
  // "minimal" is one of the off ids, so a stale default order would send
  // "none" first; the pick must still go first.
  assert.deepEqual(efforts, ["minimal"]);
});
