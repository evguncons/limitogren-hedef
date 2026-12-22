import streamlit as st
import streamlit.components.v1 as components
import base64
import os

# -----------------------------------------------------------------------------
# Sayfa Konfigürasyonu
# -----------------------------------------------------------------------------
st.set_page_config(
    page_title=" HEDEF AVM LİMİT ÖĞREN",
    page_icon="🏆",
    layout="wide"
)

# -----------------------------------------------------------------------------
# Tam Ekran ve Header/Footer Gizleme CSS
# -----------------------------------------------------------------------------
st.markdown("""
    <style>
        /* Streamlit Header, Footer ve Menüyü gizle */
        header {visibility: hidden;}
        footer {visibility: hidden;}
        #MainMenu {visibility: hidden;}
        .stDeployButton {display:none;}

        /* Ana sayfanın (Streamlit container'ı) kaydırma çubuğunu gizle */
        /* Böylece çift scroll bar oluşmaz */
        body {
            overflow: hidden; 
            margin: 0;
            padding: 0;
        }
        
        /* Streamlit'in iç konteyner boşluklarını sıfırla */
        .block-container {
            padding: 0 !important;
            margin: 0 !important;
            max-width: 100% !important;
        }

        /* iframe'i ekranın tamamına sabitle */
        iframe {
            position: fixed;
            top: 0;
            left: 0;
            width: 100vw;
            height: 100vh;
            height: 100dvh;
            border: none;
            z-index: 999999;
            display: block; /* Boşlukları önlemek için */
        }
    </style>
    """, unsafe_allow_html=True)

# -----------------------------------------------------------------------------
# Formu Gösterme
# -----------------------------------------------------------------------------
# Form "form" klasöründedir. Görseller sayfanın içine gömülür; böylece sayfa
# tek parça açılır ve ayrı bir dosya adresine ihtiyaç duymaz.
FORM_KLASORU = os.path.join(os.path.dirname(os.path.abspath(__file__)), "form")
GORSELLER = {"logo-beyaz.png": "image/png", "model.webp": "image/webp"}


def formu_hazirla():
    with open(os.path.join(FORM_KLASORU, "index.html"), "r", encoding="utf-8") as f:
        html = f.read()
    for ad, tur in GORSELLER.items():
        with open(os.path.join(FORM_KLASORU, ad), "rb") as f:
            veri = base64.b64encode(f.read()).decode("ascii")
        html = html.replace(f'src="{ad}"', f'src="data:{tur};base64,{veri}"')
    return html


try:
    components.html(formu_hazirla(), height=1000, scrolling=True)
except OSError as e:
    st.error(f"Form açılamadı: {e}")
