// @ts-nocheck
import React from "react";
import { useState } from "react";
import {
  Detail,
  List,
  Grid,
  ActionPanel,
  Action,
  Icon,
  Color,
  LaunchProps,
} from "@vicinae/api";
import { OpenAI } from "openai";
import { systemPrompt } from "./systemPrompt";
import * as Babel from "@babel/standalone";

interface AskArguments {
  question?: string;
}

export default function ListDetail(
  props: LaunchProps<{ arguments: AskArguments }>
) {
  const { question } = props.arguments;
  const [response, setResponse] = useState<string>("");
  const [renderCode, setRenderCode] = useState<React.ReactNode>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  const client = new OpenAI({
    apiKey: process.env.OPENAI_API_KEY,
  });

  const evalTSX = (code: string) => {
    try {
      let cleanCode = code.trim();

      if (cleanCode.startsWith("```tsx") || cleanCode.startsWith("```")) {
        cleanCode = cleanCode
          .replace(/^```(tsx)?\n?/, "")
          .replace(/\n?```$/, "");
      }

      if (cleanCode.includes("export default function")) {
        const match = cleanCode.match(
          /export default function \w+\(\)\s*\{[\s\S]*?return\s*\(([\s\S]*)\);?\s*\}/
        );
        if (match && match[1]) {
          cleanCode = match[1].trim();
        }
      }

      const wrappedCode = `function GeneratedComponent() { return (${cleanCode}); }`;

      const transpiled = Babel.transform(wrappedCode, {
        presets: ["react"],
        filename: "generated.tsx",
      }).code;

      const ComponentFunction = new Function(
        "React",
        "List",
        "Detail",
        "Grid",
        "ActionPanel",
        "Action",
        "Icon",
        "Color",
        "useState",
        "useEffect",
        `
        ${transpiled}
        return GeneratedComponent;
        `
      );

      const Component = ComponentFunction(
        React,
        List,
        Detail,
        Grid,
        ActionPanel,
        Action,
        Icon,
        Color,
        useState,
        React.useEffect
      );

      setRenderCode(<Component />);
    } catch (error) {
      console.error("Error evaluating TSX:", error);
      setRenderCode(
        <Detail
          markdown={`# Erro ao renderizar\n\n\`\`\`\n${
            error instanceof Error ? error.message : String(error)
          }\n\`\`\`\n\n## Código recebido:\n\n\`\`\`tsx\n${code}\n\`\`\``}
        />
      );
    }
  };

  React.useEffect(() => {
    if (!question) return;

    console.log(`Question received: ${question}`);
    setIsLoading(true);

    client.chat.completions
      .create({
        model: "gpt-5-mini",
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: question },
        ],
      })
      .then((res) => {
        console.log(`Response received: ${res.choices[0].message.content}`);
        setResponse(res.choices[0].message.content ?? "");
        setIsLoading(false);
      })
      .catch((error) => {
        console.error("Error calling OpenAI:", error);
        setRenderCode(
          <Detail
            markdown={`# Erro\n\nNão foi possível gerar a resposta.\n\n\`\`\`\n${error.message}\n\`\`\``}
          />
        );
        setIsLoading(false);
      });
  }, [question]);

  React.useEffect(() => {
    if (response && response.trim()) {
      evalTSX(response);
    }
  }, [response]);

  if (isLoading) {
    return <Detail markdown="⏳ Gerando resposta..." />;
  }

  return renderCode || <Detail markdown="Aguardando resposta..." />;
}
