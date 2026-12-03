data "google_project" "current" {
  project_id = var.project_id
}

resource "google_monitoring_notification_channel" "alert_email" {
  count = var.alert_email != "" ? 1 : 0

  depends_on = [google_project_service.apis["monitoring.googleapis.com"]]

  project      = var.project_id
  display_name = "ColoraStoriaAI Alert Email"
  type         = "email"
  labels = {
    email_address = var.alert_email
  }
}

resource "google_monitoring_alert_policy" "cloud_run_5xx" {
  count = var.alert_email != "" ? 1 : 0

  depends_on = [google_project_service.apis["monitoring.googleapis.com"]]

  project      = var.project_id
  display_name = "ColoraStoriaAI Cloud Run HTTP 5xx Errors"
  combiner     = "OR"
  enabled      = true
  severity     = "ERROR"

  conditions {
    display_name = "Cloud Run HTTP 5xx request count > 0 (5m)"

    condition_threshold {
      filter          = "resource.type = \"cloud_run_revision\" AND resource.labels.service_name = \"${var.app_name}\" AND resource.labels.location = \"${var.region}\" AND metric.type = \"run.googleapis.com/request_count\" AND metric.labels.response_code_class = \"5xx\""
      duration        = "0s"
      comparison      = "COMPARISON_GT"
      threshold_value = 0

      trigger {
        count = 1
      }

      aggregations {
        alignment_period     = "300s"
        per_series_aligner   = "ALIGN_DELTA"
        cross_series_reducer = "REDUCE_SUM"
        group_by_fields      = ["resource.label.service_name"]
      }
    }
  }

  alert_strategy {
    auto_close = "1800s"
  }

  notification_channels = [
    google_monitoring_notification_channel.alert_email[0].name,
  ]

  documentation {
    content   = "Il servizio Cloud Run `${var.app_name}` (${var.region}) ha restituito risposte HTTP 5xx. Verifica i log di Cloud Run nella console GCP per individuare eventuali errori applicativi o del provider AI."
    mime_type = "text/markdown"
  }
}

resource "google_billing_budget" "monthly_budget" {
  count = var.billing_account_id != "" && var.monthly_budget_eur > 0 ? 1 : 0

  depends_on = [google_project_service.apis["billingbudgets.googleapis.com"]]

  billing_account = var.billing_account_id
  display_name    = "ColoraStoriaAI Monthly Budget (${var.monthly_budget_eur} EUR)"

  budget_filter {
    projects               = ["projects/${data.google_project.current.number}"]
    calendar_period        = "MONTH"
    credit_types_treatment = "INCLUDE_ALL_CREDITS"
  }

  amount {
    specified_amount {
      currency_code = "EUR"
      units         = tostring(var.monthly_budget_eur)
    }
  }

  threshold_rules {
    threshold_percent = 0.5
    spend_basis       = "CURRENT_SPEND"
  }

  threshold_rules {
    threshold_percent = 0.8
    spend_basis       = "CURRENT_SPEND"
  }

  threshold_rules {
    threshold_percent = 1.0
    spend_basis       = "CURRENT_SPEND"
  }

  threshold_rules {
    threshold_percent = 1.0
    spend_basis       = "FORECASTED_SPEND"
  }

  dynamic "all_updates_rule" {
    for_each = var.alert_email != "" ? [1] : []
    content {
      monitoring_notification_channels = [
        google_monitoring_notification_channel.alert_email[0].name,
      ]
      disable_default_iam_recipients = true
    }
  }
}

# Hard blocking Spend Cap on Gemini API (generativelanguage.googleapis.com / services/AEFD-7695-64FA).
# Managed via Billing Budgets v1 REST API until hashicorp/google adds native spendCap support.
resource "terraform_data" "gemini_spend_cap" {
  count = var.billing_account_id != "" && var.gemini_spend_cap_eur > 0 ? 1 : 0

  depends_on = [
    google_project_service.apis["billingbudgets.googleapis.com"],
    google_project_service.apis["generativelanguage.googleapis.com"],
  ]

  triggers_replace = [
    var.billing_account_id,
    var.project_id,
    data.google_project.current.number,
    tostring(var.gemini_spend_cap_eur),
  ]

  input = {
    billing_account_id = var.billing_account_id
    project_id         = var.project_id
    project_number     = data.google_project.current.number
    service_id         = "AEFD-7695-64FA"
    currency_code      = "EUR"
    amount_units       = tostring(var.gemini_spend_cap_eur)
    display_name       = "ColoraStoriaAI Gemini Spend Cap (${var.gemini_spend_cap_eur} EUR)"
  }

  provisioner "local-exec" {
    command = "node ${path.module}/scripts/sync-spend-cap.mjs upsert"
    environment = {
      BILLING_ACCOUNT_ID = self.input.billing_account_id
      PROJECT_ID         = self.input.project_id
      PROJECT_NUMBER     = self.input.project_number
      SERVICE_ID         = self.input.service_id
      CURRENCY_CODE      = self.input.currency_code
      AMOUNT_UNITS       = self.input.amount_units
      DISPLAY_NAME       = self.input.display_name
    }
  }

  provisioner "local-exec" {
    when    = destroy
    command = "node ${path.module}/scripts/sync-spend-cap.mjs delete"
    environment = {
      BILLING_ACCOUNT_ID = self.input.billing_account_id
      PROJECT_ID         = self.input.project_id
      PROJECT_NUMBER     = self.input.project_number
      SERVICE_ID         = self.input.service_id
    }
  }
}
