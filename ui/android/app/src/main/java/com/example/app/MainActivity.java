package com.example.app;

import android.content.Intent;
import android.graphics.Color;
import android.os.Bundle;
import android.widget.Button;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(LiteRtChatPlugin.class);
        super.onCreate(savedInstanceState);

        // Ensure true dark background to remove white borders/flashes
        try {
            getWindow().getDecorView().setBackgroundColor(Color.parseColor("#090a12"));
            findViewById(android.R.id.content).setBackgroundColor(Color.parseColor("#090a12"));
            if (this.bridge != null && this.bridge.getWebView() != null) {
                this.bridge.getWebView().setBackgroundColor(Color.parseColor("#090a12"));
            }
        } catch (Exception ignored) {}

        Button btnOpenChat = findViewById(R.id.btn_open_chat);
        if (btnOpenChat != null) {
            btnOpenChat.setOnClickListener(v -> {
                Intent intent = new Intent(MainActivity.this, ChatActivity.class);
                startActivity(intent);
            });
        }
    }
}
