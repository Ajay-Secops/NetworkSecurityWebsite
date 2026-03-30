import { useState, useCallback } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { getListOpenaiMessagesQueryKey, getGetOpenaiConversationQueryKey } from "@workspace/api-client-react";

export type StreamMessage = {
  id: string | number;
  role: "user" | "assistant";
  content: string;
  createdAt: string;
};

export function useAiStream(conversationId: number) {
  const [isStreaming, setIsStreaming] = useState(false);
  const [streamedContent, setStreamedContent] = useState("");
  const queryClient = useQueryClient();

  const sendMessage = useCallback(async (content: string, deviceId?: number) => {
    if (!conversationId) return;

    setIsStreaming(true);
    setStreamedContent("");

    try {
      const response = await fetch(`/api/openai/conversations/${conversationId}/messages`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content, deviceId }),
      });

      if (!response.ok) throw new Error("Failed to send message");
      if (!response.body) throw new Error("No response body");

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let fullContent = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        const chunk = decoder.decode(value, { stream: true });
        const lines = chunk.split("\n\n");

        for (const line of lines) {
          if (line.startsWith("data: ")) {
            const dataStr = line.replace("data: ", "").trim();
            if (!dataStr) continue;
            
            try {
              const data = JSON.parse(dataStr);
              if (data.done) {
                break;
              }
              if (data.content) {
                fullContent += data.content;
                setStreamedContent(fullContent);
              }
            } catch (e) {
              console.error("Failed to parse SSE chunk", e);
            }
          }
        }
      }

      await queryClient.invalidateQueries({
        queryKey: getGetOpenaiConversationQueryKey(conversationId)
      });
      await queryClient.invalidateQueries({
        queryKey: getListOpenaiMessagesQueryKey(conversationId)
      });
      
    } catch (error) {
      console.error("Streaming error:", error);
    } finally {
      setIsStreaming(false);
      setStreamedContent("");
    }
  }, [conversationId, queryClient]);

  return { sendMessage, isStreaming, streamedContent };
}
