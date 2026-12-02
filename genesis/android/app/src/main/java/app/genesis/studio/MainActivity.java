package app.genesis.studio;

import android.os.Bundle;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(GenesisMattingPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
