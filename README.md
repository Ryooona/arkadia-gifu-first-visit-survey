# Arkadia岐阜店 初回来場アンケート

船橋店版を基準に、設問・レイアウト・入力チェック・LINE通知の順序を引き継いだ岐阜店版の作業用コピーです。

## 店舗差し替え済み

- ページタイトル／OGタイトル：`初回来場アンケート｜Arkadia岐阜店`
- 表示サブタイトル：`Arkadia岐阜店`
- GAS保存先：`会員一覧_岐阜店`
- 共通スプレッドシート：`1AiStDfjgb5sC-n0nnqHRDPHyqA4w4F05-tgkguPig_Y`

## 公開前に必要な岐阜店LINE設定

船橋店のLIFFやGASへ誤送信しないよう、次の3つは未設定のプレースホルダーにしています。

岐阜店の公式LINEアカウント（LINE Official Account Managerで確認済み）は `Arkadia岐阜店`（@386bjqxk）です。

1. `index.html` の `LIFF_ID` に岐阜店用LIFF ID
2. `index.html` の `GAS_API_URL` に岐阜店用GAS WebアプリURL
3. `survey-api-gifu.gs` の `LOGIN_CHANNEL_ID` に岐阜店用LINE Login channel ID

岐阜店の公式LINEに紐づくLIFFが既にある場合は、そのIDを使えます。未作成の場合は、LINE Developersで岐阜店用LIFFを作成し、`chat_message.write` を含む設定にしてから公開します。
