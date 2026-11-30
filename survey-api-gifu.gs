const CONFIG = Object.freeze({
  SHEET_NAME: '会員一覧_岐阜店',
  SPREADSHEET_ID: '1AiStDfjgb5sC-n0nnqHRDPHyqA4w4F05-tgkguPig_Y',
  // 岐阜店のLINE Login channel IDを設定する。
  LOGIN_CHANNEL_ID: '__GIFU_LOGIN_CHANNEL_ID__',
  COUPON_TITLE: '初回来店アンケート回答特典'
});

const SURVEY_HEADERS = Object.freeze([
  '★来場',
  '★登録',
  'プレイヤーネーム',
  '★ふりがな',
  'PPP ID',
  'プレイヤーネーム_ID',
  '年齢',
  '性別',
  'ポーカー歴',
  '流入経路',
  '詳細',
  '初回来店日',
  '体験会',
  '女性顧客',
  '生年月日',
  'LINEユーザーID',
  'LINE表示名',
  '回答日時',
  'クーポン送信',
  '送信日時・エラー',
  'Square登録結果',
  'Square登録実行日時',
  '★レビュー'
]);

const SURVEY_HEADER_ALIASES = Object.freeze({
  '★来場': ['★来場', '来店'],
  '★登録': ['★登録', 'Square登録']
});


/**
 * 初回設定
 */
function initialize() {
  PropertiesService
    .getScriptProperties()
    .setProperties(
      {
        SPREADSHEET_ID: CONFIG.SPREADSHEET_ID,
        LOGIN_CHANNEL_ID: CONFIG.LOGIN_CHANNEL_ID
      },
      false
    );

  getResponseSheet_();

  console.log(
    '初期設定が完了しました。'
  );
}


/**
 * API疎通確認
 */
function doGet() {
  return jsonResponse_({
    ok: true,
    message: 'Arkadia Survey API is running.'
  });
}


/**
 * GitHub Pagesから回答を受信
 */
function doPost(e) {
  try {
    if (
      !e ||
      !e.postData ||
      !e.postData.contents
    ) {
      throw new Error(
        '送信データを取得できませんでした。'
      );
    }

    const form =
      JSON.parse(
        e.postData.contents
      );

    const result =
      saveResponse_(form);

    return jsonResponse_(result);

  } catch (error) {
    console.error(error);

    return jsonResponse_({
      ok: false,
      message:
        error &&
        error.message
          ? error.message
          : String(error)
    });
  }
}


/**
 * 回答保存
 */
function saveResponse_(form) {
  const pppNickname =
    clean_(
      form.pppNickname,
      100
    );

  const pppId =
    clean_(
      form.pppId,
      100
    ).toLowerCase();

  const pppDisplayName =
    pppNickname + '_' + pppId;

  const age =
    clean_(
      form.age,
      50
    );

  const gender =
    clean_(
      form.gender,
      50
    );

  const birthday =
    clean_(
      form.birthday,
      10
    );

  const pokerExperience =
    clean_(
      form.pokerExperience,
      100
    );

  const trial =
    clean_(
      form.trial,
      10
    );

  const source =
    clean_(
      form.source,
      100
    );

  const sourceDetail =
    clean_(
      form.sourceDetail,
      500
    );

  const idToken =
    String(
      form.idToken || ''
    );

  const accessToken =
    String(
      form.accessToken || ''
    );


  /**
   * 入力チェック
   */
  if (!pppNickname) {
    throw new Error(
      'PPPプレイヤーネームを入力してください。'
    );
  }

  if (!pppId) {
    throw new Error(
      'PPP IDを入力してください。'
    );
  }

  if (
    !/^[A-Za-z0-9]{5}$/.test(
      pppId
    )
  ) {
    throw new Error(
      'PPP IDは半角英数字5桁で入力してください。'
    );
  }

  if (!age) {
    throw new Error(
      '年齢を選択してください。'
    );
  }

  if (!gender) {
    throw new Error(
      '性別を選択してください。'
    );
  }

  if (!birthday) {
    throw new Error(
      '生年月日を入力してください。'
    );
  }

  if (
    !/^\d{4}\/\d{2}\/\d{2}$/.test(
      birthday
    )
  ) {
    throw new Error(
      '生年月日を正しく入力してください。'
    );
  }

  if (!pokerExperience) {
    throw new Error(
      'ポーカーのご経験を選択してください。'
    );
  }

  if (
    pokerExperience ===
      '今日が初めて' &&
    trial !== 'yes' &&
    trial !== 'no'
  ) {
    throw new Error(
      'ポーカー体験会に参加するか選択してください。'
    );
  }

  if (!source) {
    throw new Error(
      '当店を知ったきっかけを選択してください。'
    );
  }

  if (!sourceDetail) {
    throw new Error(
      '当店を知ったきっかけの詳細を入力してください。'
    );
  }

  if (
    !idToken &&
    !accessToken
  ) {
    throw new Error(
      'LINEの本人確認情報を取得できませんでした。'
    );
  }


  /**
   * チェックボックス用
   */
  const trialChecked =
    pokerExperience ===
      '今日が初めて' &&
    trial === 'yes';

  const femaleCustomer =
    gender === '女性';


  /**
   * LINE本人確認
   */
  const profile =
    idToken
      ? verifyIdToken_(
          idToken
        )
      : verifyAccessToken_(
          accessToken
        );

  const userId =
    clean_(
      profile.sub ||
      profile.userId ||
      '',
      100
    );

  const displayName =
    clean_(
      profile.name ||
      profile.displayName ||
      '',
      100
    );

  if (!userId) {
    throw new Error(
      'LINEユーザーを確認できませんでした。'
    );
  }


  recordSurveyLineDelivery_(form.lineMessageDelivery);

  const sheet =
    getResponseSheet_();

  const lock =
    LockService
      .getScriptLock();

  lock.waitLock(10000);


  try {
    // W列（レビュー特典）を先に下まで入力していても、
    // 回答の追加先が最下部へ飛ばないよう、E列の実データを基準にする。
    const lastRow =
      getLastResponseRow_(sheet);


    /**
     * 重複回答チェック
     *
     * E列 = PPP ID
     * P列 = LINEユーザーID
     */
    if (lastRow >= 2) {
      const rows =
        sheet
          .getRange(
            2,
            1,
            lastRow - 1,
            SURVEY_HEADERS.length
          )
          .getValues();

      const duplicate =
        rows.some(
          row => {
            const savedPppId =
              String(
                row[4] || ''
              )
                .trim()
                .toLowerCase();

            const savedUserId =
              String(
                row[15] || ''
              ).trim();

            return (
              savedPppId === pppId ||
              savedUserId === userId
            );
          }
        );

      if (duplicate) {
        return {
          ok: false,
          code: 'DUPLICATE',
          message:
            'このPPP IDまたはLINEアカウントでは回答済みです。'
        };
      }
    }


    /**
     * 新しい列順で回答保存
     */
    const rowNumber =
      lastRow + 1;

    if (rowNumber > sheet.getMaxRows()) {
      sheet.insertRowsAfter(sheet.getMaxRows(), 1);
    }

    sheet
      .getRange(
        rowNumber,
        1,
        1,
        SURVEY_HEADERS.length
      )
      .setValues([
        [
      false,              // A 来店
      false,              // B Square登録
      pppNickname,        // C プレイヤーネーム
      '',                 // D ★ふりがな（スタッフ入力）
      pppId,              // E PPP ID
      pppDisplayName,     // F プレイヤーネーム_ID
      age,                // G 年齢
      gender,             // H 性別
      pokerExperience,    // I ポーカー歴
      source,             // J 流入経路
      sourceDetail,       // K 詳細
      '',                 // L 初回来店日
      trialChecked,       // M 体験会
      femaleCustomer,     // N 女性顧客
      birthday,           // O 生年月日
      userId,             // P LINEユーザーID
      displayName,        // Q LINE表示名
      new Date(),         // R 回答日時
      '送信待ち',         // S クーポン送信
      '',                 // T 送信日時・エラー
      '',                 // U Square登録結果
      '',                 // V Square登録実行日時
      '未'                // W ★レビュー
        ]
      ]);


    /**
     * 新規回答はレビュー特典を必ず「未」で開始する。
     * 既存行の入力規則も引き継ぐため、行を追加した場合にもドロップダウンを維持する。
     */
    if (rowNumber > 2) {
      sheet
        .getRange(
          rowNumber - 1,
          23
        )
        .copyTo(
          sheet.getRange(rowNumber, 23),
          SpreadsheetApp.CopyPasteType.PASTE_DATA_VALIDATION,
          false
        );
    }

    sheet
      .getRange(
        rowNumber,
        23
      )
      .setValue('未');


    /**
     * 日時表示
     */
    sheet
      .getRange(
        rowNumber,
        18
      )
      .setNumberFormat(
        'yyyy/MM/dd HH:mm'
      );

    sheet
      .getRange(
        rowNumber,
        20
      )
      .setNumberFormat(
        'yyyy/MM/dd HH:mm'
      );


    /**
     * A・B・M・N列をチェックボックス化
     */
    sheet
      .getRange(
        rowNumber,
        1
      )
      .insertCheckboxes()
      .setValue(false);

    sheet
      .getRange(
        rowNumber,
        2
      )
      .insertCheckboxes()
      .setValue(false);

    sheet
      .getRange(
        rowNumber,
        13
      )
      .insertCheckboxes()
      .setValue(
        trialChecked
      );

    sheet
      .getRange(
        rowNumber,
        14
      )
      .insertCheckboxes()
      .setValue(
        femaleCustomer
      );


    /**
     * 回答内容＋お礼＋クーポン送信
     */
    try {
      sendCoupon_(
        userId,
        {
          pppNickname:
            pppNickname,

          pppId:
            pppId,

          age:
            age,

          gender:
            gender,

          birthday:
            birthday,

          pokerExperience:
            pokerExperience,

          trial:
            trial,

          source:
            source,

          sourceDetail:
            sourceDetail
        }
      );


      sheet
        .getRange(
          rowNumber,
          19,
          1,
          2
        )
        .setValues([
          [
            '送信済み',
            new Date()
          ]
        ]);

    } catch (error) {
      const errorMessage =
        error &&
        error.message
          ? error.message
          : String(error);

      sheet
        .getRange(
          rowNumber,
          19,
          1,
          2
        )
        .setValues([
          [
            '送信失敗',
            errorMessage
          ]
        ]);

      throw new Error(
        '回答は保存されましたが、' +
        'クーポンを送信できませんでした。' +
        'スタッフへお声がけください。'
      );
    }


    return {
      ok: true
    };

  } finally {
    lock.releaseLock();
  }
}


/**
 * 回答シート取得
 */
/**
 * 回答データの実質的な最終行を取得する。
 * W列などの管理列が下まで埋まっていても、E列の回答キーだけを基準にする。
 */
function getLastResponseRow_(sheet) {
  const maxRows = sheet.getMaxRows();

  if (maxRows < 2) {
    return 1;
  }

  const values =
    sheet
      .getRange(
        2,
        5,
        maxRows - 1,
        1
      )
      .getDisplayValues();

  for (let index = values.length - 1; index >= 0; index -= 1) {
    if (String(values[index][0] || '').trim() !== '') {
      return index + 2;
    }
  }

  return 1;
}


function getResponseSheet_() {
  const spreadsheet =
    SpreadsheetApp
      .openById(
        getProperty_(
          'SPREADSHEET_ID'
        )
      );

  let sheet =
    spreadsheet
      .getSheetByName(
        CONFIG.SHEET_NAME
      );


  if (!sheet) {
    sheet =
      spreadsheet
        .insertSheet(
          CONFIG.SHEET_NAME
        );
  }


  /**
   * 新規シートの場合
   */
  if (
    sheet.getLastRow() === 0
  ) {
    sheet
      .getRange(
        1,
        1,
        1,
        SURVEY_HEADERS.length
      )
      .setValues([
        SURVEY_HEADERS
      ]);

    sheet.setFrozenRows(1);

    return sheet;
  }


  /**
   * 既存シートの列順確認
   */
  const currentHeaders =
    sheet
      .getRange(
        1,
        1,
        1,
        SURVEY_HEADERS.length
      )
      .getDisplayValues()[0];

  const correctLayout =
    SURVEY_HEADERS.every(
      (header, index) =>
        (SURVEY_HEADER_ALIASES[header] || [header])
          .indexOf(currentHeaders[index]) !== -1
    );


  if (!correctLayout) {
    throw new Error(
      '回答シートの列順が未更新です。' +
      '先にシート側GASの' +
      '「setupSquareSheet」を1回実行してください。'
    );
  }


  sheet.setFrozenRows(1);

  return sheet;
}


/**
 * ID Token検証
 */
function verifyIdToken_(
  idToken
) {
  const response =
    UrlFetchApp.fetch(
      'https://api.line.me/oauth2/v2.1/verify',
      {
        method: 'post',

        payload: {
          id_token:
            idToken,

          client_id:
            getProperty_(
              'LOGIN_CHANNEL_ID'
            )
        },

        muteHttpExceptions:
          true
      }
    );

  const status =
    response
      .getResponseCode();

  const text =
    response
      .getContentText();


  if (status !== 200) {
    console.error(text);

    throw new Error(
      'LINEログインを確認できませんでした。'
    );
  }


  return JSON.parse(
    text
  );
}


/**
 * Access Token検証
 */
function verifyAccessToken_(
  accessToken
) {
  const channelId =
    getProperty_(
      'LOGIN_CHANNEL_ID'
    );

  const verifyResponse =
    UrlFetchApp.fetch(
      'https://api.line.me/oauth2/v2.1/verify' +
      '?access_token=' +
      encodeURIComponent(
        accessToken
      ),
      {
        method: 'get',
        muteHttpExceptions:
          true
      }
    );

  const verifyText =
    verifyResponse
      .getContentText();


  if (
    verifyResponse
      .getResponseCode() !== 200
  ) {
    console.error(
      verifyText
    );

    throw new Error(
      'LINEログインを確認できませんでした。'
    );
  }


  const verified =
    JSON.parse(
      verifyText
    );


  if (
    String(
      verified.client_id
    ) !==
    String(channelId)
  ) {
    throw new Error(
      'LINEログインのチャネルが一致しません。'
    );
  }


  const profileResponse =
    UrlFetchApp.fetch(
      'https://api.line.me/v2/profile',
      {
        method: 'get',

        headers: {
          Authorization:
            'Bearer ' +
            accessToken
        },

        muteHttpExceptions:
          true
      }
    );

  const profileText =
    profileResponse
      .getContentText();


  if (
    profileResponse
      .getResponseCode() !== 200
  ) {
    console.error(
      profileText
    );

    throw new Error(
      'LINEプロフィールを取得できませんでした。'
    );
  }


  return JSON.parse(
    profileText
  );
}


/**
 * 回答内容＋お礼メッセージ＋クーポン送信
 */
function sendCoupon_(
  userId,
  customerData
) {
  const accessToken =
    getProperty_(
      'LINE_CHANNEL_ACCESS_TOKEN'
    );

  const couponId =
    getProperty_(
      'LINE_COUPON_ID'
    );


  /**
   * Flex Message内の回答一覧
   */
  const answerContents = [
    {
      type: 'text',
      text:
        'PPPプレイヤーネーム：' +
        customerData.pppNickname,
      wrap: true
    },

    {
      type: 'text',
      text:
        'PPP ID：' +
        customerData.pppId,
      wrap: true
    },

    {
      type: 'text',
      text:
        '年齢：' +
        customerData.age,
      wrap: true
    },

    {
      type: 'text',
      text:
        '性別：' +
        customerData.gender,
      wrap: true
    },

    {
      type: 'text',
      text:
        '生年月日：' +
        customerData.birthday,
      wrap: true
    },

    {
      type: 'text',
      text:
        'ポーカー歴：' +
        customerData.pokerExperience,
      wrap: true
    }
  ];


  /**
   * 今日が初めての場合だけ体験会を表示
   */
  if (
    customerData.pokerExperience ===
    '今日が初めて'
  ) {
    answerContents.push({
      type: 'text',

      text:
        'ポーカー体験会：' +
        (
          customerData.trial === 'yes'
            ? '参加する'
            : '参加しない'
        ),

      wrap: true
    });
  }


  /**
   * 流入経路
   */
  answerContents.push({
    type: 'text',

    text:
      '当店を知ったきっかけ：' +
      customerData.source,

    wrap: true
  });


  /**
   * 詳細表示
   */
  if (
    customerData.sourceDetail
  ) {
    answerContents.push({
      type: 'text',

      text:
        '詳細：' +
        customerData.sourceDetail,

      wrap: true
    });
  }


  /**
   * Flex Message
   */
  const flexMessage = {
    type: 'flex',

    altText:
      'アンケート回答内容',

    contents: {
      type: 'bubble',

      header: {
        type: 'box',
        layout: 'vertical',

        contents: [
          {
            type: 'text',
            text:
              'アンケート回答内容',
            weight: 'bold',
            size: 'lg'
          }
        ]
      },

      body: {
        type: 'box',
        layout: 'vertical',
        spacing: 'md',

        contents: [
          {
            type: 'text',

            text:
              customerData.pppNickname +
              '_' +
              customerData.pppId,

            weight: 'bold',
            size: 'xl',
            wrap: true
          },

          {
            type: 'separator'
          },

          {
            type: 'box',
            layout: 'vertical',
            spacing: 'sm',

            contents:
              answerContents
          }
        ]
      }
    }
  };


  /**
   * LINEへ送信
   */
  const response =
    UrlFetchApp.fetch(
      'https://api.line.me/v2/bot/message/push',
      {
        method: 'post',

        contentType:
          'application/json',

        headers: {
          Authorization:
            'Bearer ' +
            accessToken
        },

        payload:
          JSON.stringify({
            to:
              userId,

            messages: [
              flexMessage,

              {
                type: 'text',

                text:
                  customerData.pppNickname +
                  '_' +
                  customerData.pppId +
                  ' 様\n\n' +
                  'ご回答ありがとうございました！\n' +
                  '初回来店アンケート回答特典のクーポンをお送りします🎁\n' +
                  'ご利用の際はスタッフへご提示ください。'
              },

              {
                type: 'coupon',

                couponId:
                  couponId
              }
            ]
          }),

        muteHttpExceptions:
          true
      }
    );

  const status =
    response
      .getResponseCode();

  const text =
    response
      .getContentText();


  if (status !== 200) {
    console.error(text);

    throw new Error(
      'LINE APIエラー: ' +
      text
    );
  }
}


/**
 * クーポンID取得
 */
function setupCouponId() {
  const properties =
    PropertiesService
      .getScriptProperties();

  const accessToken =
    getProperty_(
      'LINE_CHANNEL_ACCESS_TOKEN'
    );

  const response =
    UrlFetchApp.fetch(
      'https://api.line.me/v2/bot/coupon?status=RUNNING',
      {
        method: 'get',

        headers: {
          Authorization:
            'Bearer ' +
            accessToken
        },

        muteHttpExceptions:
          true
      }
    );

  const text =
    response
      .getContentText();


  if (
    response
      .getResponseCode() !== 200
  ) {
    throw new Error(
      'クーポン一覧を取得できませんでした：' +
      text
    );
  }


  const data =
    JSON.parse(
      text
    );

  const coupon =
    (
      data.items || []
    ).find(
      item =>
        item.title ===
        CONFIG.COUPON_TITLE
    );


  if (!coupon) {
    throw new Error(
      '「' +
      CONFIG.COUPON_TITLE +
      '」が見つかりませんでした。'
    );
  }


  properties.setProperty(
    'LINE_COUPON_ID',
    coupon.couponId
  );

  console.log(
    'クーポンIDを設定しました：' +
    coupon.couponId
  );
}


/**
 * プロパティ取得
 */
function getProperty_(
  name
) {
  const value =
    PropertiesService
      .getScriptProperties()
      .getProperty(name);


  if (!value) {
    throw new Error(
      name +
      ' が設定されていません。'
    );
  }


  return value;
}


/**
 * JSONレスポンス
 */
function jsonResponse_(
  data
) {
  return ContentService
    .createTextOutput(
      JSON.stringify(data)
    )
    .setMimeType(
      ContentService
        .MimeType
        .JSON
    );
}


/**
 * 文字列整形
 */
function clean_(
  value,
  maxLength
) {
  return String(
    value || ''
  )
    .trim()
    .slice(
      0,
      maxLength
    );
}

/** 通知不達を調査するため、個人情報を含まない送信結果だけを実行ログへ記録。 */
function recordSurveyLineDelivery_(value) {
  const delivery = value && typeof value === 'object' ? value : {};
  const allowedStatus = ['not_attempted', 'attempting', 'sent', 'failed', 'unsupported_context'];
  const status = allowedStatus.indexOf(delivery.status) >= 0 ? delivery.status : 'legacy_client';
  const safeCode = function(value) {return typeof value === 'string' ? value.replace(/[^A-Za-z0-9_.-]/g, '').slice(0, 40) : '';};
  console.log('SURVEY_LINE_DELIVERY ' + JSON.stringify({
    status: status,
    build: safeCode(delivery.build),
    inClient: delivery.inClient === true,
    contextType: safeCode(delivery.contextType),
    sdkVersion: safeCode(delivery.sdkVersion),
    errorCode: safeCode(delivery.errorCode)
  }));
}
